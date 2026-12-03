import { BadRequestException } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { PrivateNetworkEgressPolicy } from './egress-policy';

jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));

const resolveDomain = lookup as unknown as jest.Mock;

describe('PrivateNetworkEgressPolicy', () => {
  let egressPolicy: PrivateNetworkEgressPolicy;

  beforeEach(() => {
    resolveDomain.mockReset();
    egressPolicy = new PrivateNetworkEgressPolicy();
  });

  it.each([
    ['loopback IPv4', 'http://127.0.0.1/'],
    ['loopback IPv4 fora de 127.0.0.1', 'http://127.10.20.30:8080/'],
    ['endereço não especificado IPv4', 'http://0.0.0.0/'],
    ['faixa privada 10.0.0.0/8', 'http://10.0.0.5/'],
    ['faixa privada 172.16.0.0/12', 'http://172.20.0.3/'],
    ['faixa privada 192.168.0.0/16', 'https://192.168.1.10/'],
    ['faixa compartilhada 100.64.0.0/10', 'http://100.64.1.1/'],
    ['link-local IPv4', 'http://169.254.10.20/'],
    ['metadados da AWS e do GCP', 'http://169.254.169.254/latest/meta-data/'],
    ['metadados da Alibaba Cloud', 'http://100.100.100.200/'],
    ['loopback IPv6', 'http://[::1]/'],
    ['endereço não especificado IPv6', 'http://[::]/'],
    ['faixa privada IPv6', 'http://[fd12:3456::1]/'],
    ['link-local IPv6', 'http://[fe80::1]/'],
    ['metadados da AWS em IPv6', 'http://[fd00:ec2::254]/'],
    ['loopback IPv4 mapeado em IPv6', 'http://[::ffff:127.0.0.1]/'],
    ['metadados mapeados em IPv6', 'http://[::ffff:169.254.169.254]/'],
  ])('recusa %s (%s)', async (_rangeName, internalUrl) => {
    await expect(egressPolicy.validate(internalUrl)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    'file:///etc/passwd',
    'ftp://example.com/arquivo',
    'gopher://example.com/',
    'javascript:alert(1)',
  ])('recusa o esquema não http de %s', async (nonHttpUrl) => {
    await expect(egressPolicy.validate(nonHttpUrl)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(resolveDomain).not.toHaveBeenCalled();
  });

  it.each([
    ['10.0.0.5', 4],
    ['fd00::5', 6],
  ])(
    'recusa o domínio que resolve para o IP privado %s',
    async (privateAddress, family) => {
      resolveDomain.mockResolvedValue([{ address: privateAddress, family }]);

      await expect(
        egressPolicy.validate('https://interno.example.com/'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(resolveDomain).toHaveBeenCalledWith('interno.example.com', {
        all: true,
        verbatim: true,
      });
    },
  );
});
