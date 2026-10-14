import { normalizar } from '../compartilhado/texto';
import {
  Alvo,
  Categoria,
  CodigoDaCategoria,
  Escolha,
  OpcaoDeAlvo,
  ROTULO_DO_PAPEL,
  diaEHora,
  noComeco,
} from './pendencia';
import { Mensagem, Solucao, Substituto, ViagemAfetada } from './solucao';

/**
 * Os textos do "Avisar um problema" como no design (041): a lista do passo 2, a frase da tarefa, as linhas de
 * apoio de "O que fazer", quem cuida e a mensagem final. Só texto da tela: nada disso é gravado.
 */

/** "a, b e c". */
export function emLista(itens: readonly string[]): string {
  if (itens.length <= 1) {
    return itens.join('');
  }
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** "o micro 1014", "a van 1016". */
function comArtigo(rotulo: string): string {
  return (rotulo.startsWith('van ') ? 'a ' : 'o ') + rotulo;
}

/** "do micro 1014", "da van 1016". */
function comDe(rotulo: string): string {
  return (rotulo.startsWith('van ') ? 'da ' : 'do ') + rotulo;
}

// --- Passo 2 (RN-3) ---

/** Até 8 linhas sem busca e até 10 com busca (RN-3). */
export const LINHAS_SEM_BUSCA = 8;
export const LINHAS_COM_BUSCA = 10;

/**
 * Pela próxima saída e, no empate, pelo prefixo ou pelo nome; quem não tem saída depois de agora vai para o fim
 * (RN-3).
 */
export function porHorario(opcoes: readonly OpcaoDeAlvo[]): OpcaoDeAlvo[] {
  const chave = (o: OpcaoDeAlvo) => o.prefixo ?? o.rotulo;
  return [...opcoes].sort((a, b) => {
    const sa = a.proximaSaida ?? '99:99';
    const sb = b.proximaSaida ?? '99:99';
    if (sa !== sb) {
      return sa < sb ? -1 : 1;
    }
    return chave(a).localeCompare(chave(b), 'pt-BR', { numeric: true });
  });
}

/** A busca do passo 2: pelo nome e pela descrição da linha, sem acento. */
export function bateComABusca(o: OpcaoDeAlvo, busca: string): boolean {
  const b = normalizar(busca);
  if (!b) {
    return true;
  }
  const l = linhaDoAlvo(o);
  return normalizar(`${o.rotulo} ${l.descricao}`).includes(b);
}

export interface LinhaDoAlvo {
  nome: string;
  descricao: string;
  /** "próx. 12:35", "sem mais viagens", "livre" ou vazio. */
  direita: string;
  /** A direita é a próxima saída (texto escuro). */
  proxima: boolean;
}

/** Uma linha da lista do passo 2 (RN-3). */
export function linhaDoAlvo(o: OpcaoDeAlvo): LinhaDoAlvo {
  const nome = noComeco(o.rotulo);
  const ondeVai = `linha ${o.linha} · ${o.cliente ?? ''}`.trim();
  if (o.proximaSaida) {
    return { nome, descricao: ondeVai, direita: `próx. ${o.proximaSaida}`, proxima: true };
  }
  if (o.tipo === 'veiculo') {
    if (o.linha) {
      return {
        nome,
        descricao: `linha ${o.linha} · sem mais viagens hoje`,
        direita: '',
        proxima: false,
      };
    }
    return { nome, descricao: o.situacao ?? '', direita: '', proxima: false };
  }
  if (o.linha) {
    return { nome, descricao: ondeVai, direita: 'sem mais viagens', proxima: false };
  }
  return { nome, descricao: o.situacao ?? '', direita: 'livre', proxima: false };
}

/** O título da lista do passo 2 (RN-3). */
export function tituloDaLista(c: Categoria | null, busca: string): string {
  if (busca.trim()) {
    return 'Resultados na escala de hoje';
  }
  if (c?.aceita === 'veiculo') {
    return 'Ônibus da escala de hoje · por horário';
  }
  if (c?.aceita === 'motorista') {
    return 'Motoristas da escala de hoje · por horário';
  }
  return 'Da escala de hoje · por horário';
}

// --- Solução (RN-5 a RN-8) ---

/** A frase da tarefa na linha "Abrir pendência" (RN-8). Não é gravada. */
export function fraseDaTarefa(c: CodigoDaCategoria, alvo: Alvo, impedeRodar: boolean): string {
  const r = alvo.rotulo;
  if (alvo.tipo === 'motorista') {
    switch (c) {
      case 'motorista_faltou':
        return `Registrar a falta de ${r} e falar com ele`;
      case 'acidente':
        return `Falar com ${r} sobre o acidente`;
      default:
        return `Verificar o problema com ${r}`;
    }
  }
  switch (c) {
    case 'pneu_furado':
      return `Trocar o pneu ${comDe(r)}`;
    case 'quebrou':
      return impedeRodar
        ? `Consertar ${comArtigo(r)} (não liga)`
        : `Verificar o defeito ${comDe(r)}`;
    case 'ar_condicionado':
      return `Consertar o ar-condicionado ${comDe(r)}`;
    case 'abastecer':
      return `Abastecer ${comArtigo(r)}`;
    case 'acidente':
      return `Registrar o acidente ${comDe(r)}: boletim, seguro e fotos`;
    default:
      return `Verificar o problema ${comDe(r)}`;
  }
}

/** "Nenhuma viagem afetada se o pneu for trocado até 12:05" (RN-6). */
export function textoDoConsertoRapido(c: CodigoDaCategoria, prazo: string | null): string {
  const hora = prazo ? prazo.slice(11, 16) : '';
  switch (c) {
    case 'pneu_furado':
      return `Nenhuma viagem afetada se o pneu for trocado até ${hora}`;
    case 'abastecer':
      return `Nenhuma viagem afetada se for abastecido até ${hora}`;
    default:
      return `Nenhuma viagem afetada se resolvido até ${hora}`;
  }
}

/** "Próxima viagem do micro 1014: 12:35, linha 202 (Robson Bittencourt)." */
export function textoDaProximaViagem(alvo: Alvo, v: ViagemAfetada): string {
  const quem = v.motorista ? ` (${v.motorista})` : '';
  return `Próxima viagem ${comDe(alvo.rotulo)}: ${v.saida}, linha ${v.linha ?? '—'}${quem}.`;
}

/** "viagem 015 (07:05)" ou "viagens 015 (07:05) e 036 (18:05)". */
function viagens(lista: readonly ViagemAfetada[]): string {
  const itens = lista.map((v) => `${v.numero} (${v.saida})`);
  return lista.length === 1 ? `viagem ${itens[0]}` : `viagens ${emLista(itens)}`;
}

/** O substituto em uso: o apto escolhido no "Ou usar" ou o único da solução. */
export function substitutoEmUso(s: Solucao, apto: number): Substituto | null {
  const escolhido = s.aptos?.[apto]?.substituto;
  if (escolhido) {
    return escolhido;
  }
  return s.substituto ? (s.afetadas[0]?.substituto ?? null) : null;
}

/** A linha de apoio de "Trocar nas viagens afetadas" (RN-7, item 1). */
export function textoDoTrocar(s: Solucao, apto: number): string {
  const lista = s.afetadas;
  if (lista.length === 0) {
    return 'Nada a trocar — nenhuma viagem afetada';
  }
  if (s.semSubstituto) {
    return 'Sem substituto livre agora — o tráfego precisa escalar alguém';
  }
  const sub = substitutoEmUso(s, apto);
  if (!sub) {
    // Um substituto por viagem (016c RN-4).
    return lista
      .filter((v) => v.substituto)
      .map((v) => `${v.numero} → ${v.substituto!.rotulo}`)
      .join(', ');
  }
  const de = s.campo === 'motorista' ? (lista[0].motorista ?? '') : (lista[0].veiculo ?? '');
  if (s.campo === 'motorista' || lista.length === 1) {
    return `${de} → ${sub.rotulo} ${lista.length === 1 ? 'na' : 'nas'} ${viagens(lista)}`;
  }
  return `${de} → ${sub.rotulo} nas ${lista.length} viagens, a partir das ${lista[0].saida}`;
}

/** As prévias aos motoristas com o substituto em uso. */
export function mensagensAosMotoristas(s: Solucao, apto: number): Mensagem[] {
  return s.aptos?.[apto]?.mensagensAosMotoristas ?? s.mensagensAosMotoristas;
}

export function mensagensAoCliente(s: Solucao, apto: number): Mensagem[] {
  return s.aptos?.[apto]?.mensagensAoCliente ?? s.mensagensAoCliente;
}

/** "Para Bruno Carvalho e Vinícius Lima" (RN-7, item 2). */
export function paraOsMotoristas(m: readonly Mensagem[]): string {
  return m.length ? `Para ${emLista(m.map((x) => x.para))}` : 'Nenhum motorista para avisar';
}

/** "Para Sílvia Rangel · Metalúrgica Ferrovale" (RN-7, item 3). */
export function paraOCliente(m: readonly Mensagem[]): string {
  return m.length
    ? `Para ${emLista(m.map((x) => x.para.replace(', ', ' · ')))}`
    : 'Nenhum cliente afetado';
}

/**
 * A prévia aos motoristas num quadro só, como no design: o cabeçalho da 015c uma vez e a linha de cada
 * motorista.
 */
export function previaDosMotoristas(m: readonly Mensagem[]): string {
  if (m.length === 0) {
    return '';
  }
  const [cabecalho] = m[0].texto.split('\n');
  const linhas = m.flatMap((x) => {
    const partes = x.texto.split('\n');
    return partes[0] === cabecalho ? partes.slice(1) : partes;
  });
  return [cabecalho, ...linhas].join('\n');
}

/** "pendência: Tráfego" / "Eu" / "Oficina": o papel de quem cuida, como no controle "Para". */
export function rotuloDoPara(e: Escolha): string {
  if (e.eu) {
    return 'Eu';
  }
  return e.papel ? ROTULO_DO_PAPEL[e.papel] : '';
}

const PAPEL_NA_FRASE: Record<string, string> = {
  manutencao: 'manutenção',
  trafego: 'tráfego',
  administrativo: 'escritório',
  diretor: 'diretor',
  administrador: 'admin da empresa',
};

const QUALQUER: Record<string, string> = {
  manutencao: 'qualquer pessoa da Oficina',
  trafego: 'qualquer pessoa do Tráfego',
  administrativo: 'qualquer pessoa do Escritório',
  diretor: 'qualquer diretor',
  administrador: 'qualquer admin da empresa',
};

/** "Sr. Lessa (você)", "Júlio Ramos, tráfego" ou "qualquer pessoa da Oficina" (RN-7, item 5). */
export function quemCuida(e: Escolha, nomeDaSessao: string, pessoa: string | null): string {
  if (e.eu) {
    return `${nomeDaSessao} (você)`;
  }
  if (!e.papel) {
    return '';
  }
  if (e.pessoaId && pessoa) {
    return `${pessoa}, ${PAPEL_NA_FRASE[e.papel] ?? e.papel}`;
  }
  return QUALQUER[e.papel] ?? '';
}

/** O que a mensagem final precisa saber do "Resolver agora". */
export interface Feito {
  campo: 'veiculo' | 'motorista';
  /** O substituto que entrou; nulo sem troca. */
  substituto: Substituto | null;
  /** As viagens trocadas. */
  trocadas: readonly ViagemAfetada[];
  mensagens: number;
  os: string | null;
  quemCuida: Escolha;
  agora: Date;
}

/**
 * "✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego" (RN-10): só as
 * partes que aconteceram.
 */
export function mensagemFinal(f: Feito): string {
  const partes: string[] = [];
  if (f.substituto && f.trocadas.length) {
    if (f.campo === 'veiculo') {
      const linhas = [...new Set(f.trocadas.map((v) => v.linha).filter((l): l is string => !!l))];
      partes.push(
        `${noComeco(f.substituto.nome)} assume a${linhas.length > 1 ? 's linhas' : ' linha'} ${emLista(linhas)}`,
      );
    } else {
      partes.push(
        `${f.substituto.nome} assume a${f.trocadas.length > 1 ? 's' : ''} ${viagens(f.trocadas)}`,
      );
    }
  }
  if (f.mensagens > 0) {
    partes.push(f.mensagens === 1 ? '1 mensagem enviada' : `${f.mensagens} mensagens enviadas`);
  }
  if (f.os) {
    partes.push(`conserto aberto (${f.os})`);
  }
  const para = rotuloDoPara(f.quemCuida);
  if (para) {
    const prazo = f.quemCuida.prazo
      ? diaEHora(f.quemCuida.prazo, f.agora).replace('hoje, ', '')
      : '';
    partes.push(`pendência: ${para}${prazo ? ` até ${prazo}` : ''}`);
  }
  return `✓ Pronto — ${partes.join(' · ')}`;
}

/** A escala mudou por outra pessoa (016c RN-7): aparece no lugar do aviso laranja (CA-11). */
export const ESCALA_MUDOU = 'A escala mudou. A solução foi atualizada.';

/** "Só registrar" (RN-10). */
export const PROBLEMA_REGISTRADO = 'Problema registrado. Fica nos alertas até alguém decidir.';

/** Quanto tempo a mensagem final fica na tela (RN-10). */
export const DURACAO_DA_MENSAGEM_FINAL = 12_000;
