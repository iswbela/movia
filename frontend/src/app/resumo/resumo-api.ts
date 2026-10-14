import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** A escolha da própria pessoa na empresa da sessão (020, RN-3). */
export interface EscolhaDoResumo {
  ligado: boolean;
  /** false para o admin do sistema, que não recebe o resumo (RN-1): o interruptor não aparece. */
  disponivel: boolean;
}

export type Severidade =
  'BLOQUEANTE' | 'CRITICO' | 'ATENCAO' | 'NEUTRO' | 'POSITIVO' | 'INFORMATIVO';

/** O resumo aberto pelo link público (020, RN-10), sem o nome de quem recebeu. */
export interface ResumoPublico {
  empresa: string;
  /** aaaa-mm-dd. */
  dia: string;
  /** "terça, 06/10/2026". */
  diaPorExtenso: string;
  /** "05:00". */
  geradoAs: string;
  precisaDeVoce: { rotulo: string; texto: string; severidade: Severidade }[];
  hoje: { chave: string; titulo: string; texto: string }[];
}

export const TEXTOS_DO_RESUMO = {
  titulo: 'Resumo diário por e-mail',
  explicacao: 'Às 05:00, com o que precisa de atenção hoje.',
  ligado: 'Resumo diário ligado.',
  desligado: 'Resumo diário desligado.',
  naoSalvou: 'Não foi possível salvar. Tente de novo.',
  naoCarregou: 'Não foi possível carregar o resumo diário.',
  expirado: 'Este link expirou. Os resumos valem só até o fim do dia.',
  invalido: 'Link inválido.',
  semConexao: 'Não foi possível abrir o resumo. Verifique sua conexão e tente de novo.',
  desatualizado: 'Pode estar desatualizado. Para ver agora, entre no Movia.',
  nada: 'Nada precisa de você agora.',
} as const;

@Injectable({ providedIn: 'root' })
export class ResumoDiarioService {
  private readonly http = inject(HttpClient);

  escolha(): Observable<EscolhaDoResumo> {
    return this.http.get<EscolhaDoResumo>('/api/resumo-diario/escolha');
  }

  gravar(ligado: boolean): Observable<EscolhaDoResumo> {
    return this.http.put<EscolhaDoResumo>('/api/resumo-diario/escolha', { ligado });
  }

  /** O link público: sem sessão; a empresa vem só do código. */
  abrir(codigo: string): Observable<ResumoPublico> {
    return this.http.get<ResumoPublico>(`/api/publico/resumos/${encodeURIComponent(codigo)}`);
  }
}
