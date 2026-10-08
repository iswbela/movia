import { Injectable } from '@angular/core';

/**
 * Hora atual do sistema. Os testes trocam por uma data fixa (ex.: 06/10/2026, o relógio da demo).
 * As contas de calendário usam o fuso America/Sao_Paulo.
 */
@Injectable({ providedIn: 'root' })
export class Relogio {
  agora(): Date {
    return new Date();
  }

  /** Ano corrente em São Paulo. */
  anoAtual(): number {
    return Number(
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(
        this.agora(),
      ),
    );
  }
}
