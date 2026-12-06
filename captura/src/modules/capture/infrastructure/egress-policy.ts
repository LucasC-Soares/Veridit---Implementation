import { BadRequestException, Injectable } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { EgressPolicy } from '../domain/media-sessions.port';

const ALLOWED_PROTOCOLS = ['http:', 'https:'];

const LOOPBACK_RANGES = [
  { network: '127.0.0.0', prefix: 8, family: 'ipv4' },
  { network: '::1', prefix: 128, family: 'ipv6' },
] as const;

const UNSPECIFIED_RANGES = [
  { network: '0.0.0.0', prefix: 8, family: 'ipv4' },
  { network: '::', prefix: 128, family: 'ipv6' },
] as const;

const PRIVATE_RANGES = [
  { network: '10.0.0.0', prefix: 8, family: 'ipv4' },
  { network: '172.16.0.0', prefix: 12, family: 'ipv4' },
  { network: '192.168.0.0', prefix: 16, family: 'ipv4' },
  { network: '100.64.0.0', prefix: 10, family: 'ipv4' },
  { network: 'fc00::', prefix: 7, family: 'ipv6' },
] as const;

const LINK_LOCAL_RANGES = [
  { network: '169.254.0.0', prefix: 16, family: 'ipv4' },
  { network: 'fe80::', prefix: 10, family: 'ipv6' },
] as const;

const CLOUD_METADATA_ADDRESSES = [
  { address: '169.254.169.254', family: 'ipv4' },
  { address: '100.100.100.200', family: 'ipv4' },
  { address: 'fd00:ec2::254', family: 'ipv6' },
] as const;

@Injectable()
export class PrivateNetworkEgressPolicy implements EgressPolicy {
  private readonly blockedAddresses = this.buildBlockedAddresses();

  async validate(value: string): Promise<void> {
    const url = this.parse(value);
    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
      throw new BadRequestException('Somente HTTP e HTTPS são permitidos.');
    }
    const addresses = await this.resolveAddresses(this.hostnameOf(url));
    if (addresses.some((address) => this.isBlocked(address))) {
      throw new BadRequestException('A URL aponta para uma rede privada.');
    }
  }

  private parse(value: string): URL {
    try {
      return new URL(value);
    } catch {
      throw new BadRequestException('URL inválida.');
    }
  }

  private hostnameOf(url: URL): string {
    const hostname = url.hostname.toLowerCase();
    const isBracketedIpv6 = hostname.startsWith('[') && hostname.endsWith(']');
    if (isBracketedIpv6) {
      return hostname.slice(1, -1);
    }
    return hostname;
  }

  private async resolveAddresses(hostname: string): Promise<string[]> {
    if (isIP(hostname)) {
      return [hostname];
    }
    try {
      const resolved = await lookup(hostname, { all: true, verbatim: true });
      return resolved.map(({ address }) => address);
    } catch {
      return [];
    }
  }

  private isBlocked(address: string): boolean {
    const family = isIP(address) === 6 ? 'ipv6' : 'ipv4';
    return this.blockedAddresses.check(address, family);
  }

  private buildBlockedAddresses(): BlockList {
    const blockList = new BlockList();
    const blockedRanges = [
      ...LOOPBACK_RANGES,
      ...UNSPECIFIED_RANGES,
      ...PRIVATE_RANGES,
      ...LINK_LOCAL_RANGES,
    ];
    for (const { network, prefix, family } of blockedRanges) {
      blockList.addSubnet(network, prefix, family);
    }
    for (const { address, family } of CLOUD_METADATA_ADDRESSES) {
      blockList.addAddress(address, family);
    }
    return blockList;
  }
}
