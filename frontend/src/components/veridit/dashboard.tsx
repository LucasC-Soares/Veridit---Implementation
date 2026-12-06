'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { captureService } from '@/services/capture.service';
import { creditsService } from '@/services/credits.service';
import type { ListedCaptureRecord } from '@/types/veridit';
import { CaptureStatusChip, formatDateTime } from './records';
import { ScreenView } from './screen-view';

const FIRST_PAGE = 1;
const RECENT_RECORDS_LIMIT = 3;

export function Dashboard() {
  const [name, setName] = useState('usuário');
  const [balance, setBalance] = useState<number>();
  const [recentRecords, setRecentRecords] = useState<ListedCaptureRecord[]>();

  useEffect(() => {
    const rawUser = window.localStorage.getItem('veridit.user');
    if (!rawUser) return;
    try {
      setName(JSON.parse(rawUser).name ?? 'usuário');
    } catch {
      window.localStorage.removeItem('veridit.user');
    }
  }, []);

  useEffect(() => {
    void creditsService
      .getBalance()
      .then(({ balance: currentBalance }) => setBalance(currentBalance))
      .catch(() => setBalance(undefined));
    void captureService
      .list(FIRST_PAGE, RECENT_RECORDS_LIMIT)
      .then(({ data }) => setRecentRecords(data))
      .catch(() => setRecentRecords([]));
  }, []);

  return <ScreenView eyebrow="O que você quer fazer agora?" title={`Olá, ${name}`}>
    <div className="row" style={{ gap: 28 }}>
      <div className="col" style={{ flex: '2 1 520px', gap: 28 }}>
        <section className="box dash col" aria-label="Novo registro">
          <h2>Registrar um conteúdo</h2>
          <p>Informe o endereço do site; a captura roda no servidor, em ambiente isolado.</p>
          <div><Link className="btn pri" href="/capture">Novo registro</Link></div>
        </section>
        <section className="box col" aria-label="Últimos registros">
          <h2>Últimos registros</h2>
          {recentRecords?.length === 0 && <p className="mut">Você ainda não possui registros.</p>}
          {recentRecords && recentRecords.length > 0 && <ul>
            {recentRecords.map((record) => (
              <li className="row" key={record.id} style={{ justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--rule)', flexWrap: 'nowrap' }}>
                <div className="col" style={{ gap: 2 }}>
                  <Link className="lk" href={record.status === 'IN_PROGRESS' ? `/capture/${record.id}` : `/records/${record.id}`}>{record.title}</Link>
                  <span className="sm mut">{formatDateTime(record.startedAt)}</span>
                </div>
                <CaptureStatusChip status={record.status} />
              </li>
            ))}
          </ul>}
          <div style={{ padding: '4px 0 18px' }}>
            <Link className="lk" href="/records">Ver todos os registros</Link>
          </div>
        </section>
      </div>
      <aside className="box col" style={{ flex: '1 1 280px' }} aria-label="Créditos">
        <h2>Créditos</h2>
        <p style={{ fontStretch: '112%', fontWeight: 800, fontVariationSettings: "'wdth' 112", fontSize: 48, lineHeight: 1 }}>{balance ?? '—'}</p>
        <p className="mut">disponíveis</p>
        <hr className="hr" />
        <Link className="btn full" href="/credits">Comprar créditos</Link>
      </aside>
    </div>
  </ScreenView>;
}
