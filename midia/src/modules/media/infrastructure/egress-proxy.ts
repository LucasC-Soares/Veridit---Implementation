import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  createServer,
  IncomingMessage,
  request as forwardRequest,
  ServerResponse,
} from 'node:http';
import { AddressInfo, connect, isIP, Socket } from 'node:net';
import { Duplex, pipeline } from 'node:stream';
import { EGRESS_POLICY, EgressPolicy } from '../domain/egress-policy.port';
import { EgressProxy } from '../domain/egress-proxy.port';

const PROXY_HOST = '127.0.0.1';
const ANY_FREE_PORT = 0;
const DEFAULT_PORT_BY_PROTOCOL: Record<string, number> = {
  'http:': 80,
  'https:': 443,
};
const TUNNEL_ESTABLISHED = 'HTTP/1.1 200 Connection Established\r\n\r\n';
const TUNNEL_REFUSED = 'HTTP/1.1 403 Forbidden\r\n\r\n';
const HTTP_BAD_GATEWAY = 502;

@Injectable()
export class PolicyEnforcingEgressProxy
  implements EgressProxy, OnModuleDestroy
{
  private readonly server = createServer((req, res) => {
    void this.forwardHttpRequest(req, res);
  });
  private listening?: Promise<string>;

  constructor(@Inject(EGRESS_POLICY) private readonly egress: EgressPolicy) {
    this.server.on(
      'connect',
      (req: IncomingMessage, clientSocket: Duplex, head: Buffer) => {
        void this.openTunnel(req, clientSocket, head);
      },
    );
  }

  serverUrl(): Promise<string> {
    this.listening ??= this.listen();
    return this.listening;
  }

  onModuleDestroy(): void {
    if (this.listening) {
      this.server.close();
    }
  }

  private listen(): Promise<string> {
    return new Promise((resolve) => {
      this.server.listen(ANY_FREE_PORT, PROXY_HOST, () => {
        const { port } = this.server.address() as AddressInfo;
        resolve(`http://${PROXY_HOST}:${port}`);
      });
    });
  }

  private async openTunnel(
    req: IncomingMessage,
    clientSocket: Duplex,
    head: Buffer,
  ): Promise<void> {
    clientSocket.on('error', () => clientSocket.destroy());
    let upstream: Socket;
    try {
      upstream = await this.connectToAllowedHost(new URL(`https://${req.url}`));
    } catch {
      clientSocket.end(TUNNEL_REFUSED);
      return;
    }
    const closeTunnel = () => {
      clientSocket.destroy();
      upstream.destroy();
    };
    clientSocket.write(TUNNEL_ESTABLISHED);
    upstream.write(head);
    pipeline(clientSocket, upstream, closeTunnel);
    pipeline(upstream, clientSocket, closeTunnel);
  }

  private async forwardHttpRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    let targetUrl: URL;
    let upstreamSocket: Socket;
    try {
      targetUrl = new URL(req.url ?? '');
      upstreamSocket = await this.connectToAllowedHost(targetUrl);
    } catch {
      res.destroy();
      return;
    }
    const upstream = forwardRequest(targetUrl, {
      method: req.method,
      headers: req.headers,
      createConnection: () => upstreamSocket,
    });
    upstream.on('response', (upstreamResponse) => {
      res.writeHead(
        upstreamResponse.statusCode ?? HTTP_BAD_GATEWAY,
        upstreamResponse.headers,
      );
      pipeline(upstreamResponse, res, () => upstreamSocket.destroy());
    });
    upstream.on('error', () => res.destroy());
    pipeline(req, upstream, () => undefined);
  }

  private async connectToAllowedHost(url: URL): Promise<Socket> {
    await this.egress.validate(url.href);
    const socket = await this.openSocket(
      this.hostnameOf(url),
      this.portOf(url),
    );
    try {
      await this.egress.validate(this.urlOfConnectedAddress(socket));
    } catch (error) {
      socket.destroy();
      throw error;
    }
    return socket;
  }

  private openSocket(host: string, port: number): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host, port });
      socket.once('connect', () => {
        resolve(socket);
      });
      socket.once('error', reject);
    });
  }

  private hostnameOf(url: URL): string {
    const isBracketedIpv6 =
      url.hostname.startsWith('[') && url.hostname.endsWith(']');
    if (isBracketedIpv6) {
      return url.hostname.slice(1, -1);
    }
    return url.hostname;
  }

  private portOf(url: URL): number {
    if (url.port) {
      return Number(url.port);
    }
    return DEFAULT_PORT_BY_PROTOCOL[url.protocol];
  }

  private urlOfConnectedAddress(socket: Socket): string {
    const address = socket.remoteAddress ?? '';
    if (isIP(address) === 6) {
      return `http://[${address}]/`;
    }
    return `http://${address}/`;
  }
}
