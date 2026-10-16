/**
 * Os vídeos de exemplo da massa (demanda 045, RN-9): sem arquivo, a tela desenha a câmera no canvas, no mesmo
 * instante da linha do tempo. A câmera frontal mostra a estrada e o carro da frente; a da cabine, o motorista
 * com a caixa da detecção (verde atento, vermelha no evento). As cores são as de uma câmera infravermelha e não
 * mudam com o tema.
 */

export interface QuadroDoExemplo {
  tipo: 'cochilo' | 'celular' | 'bocejo' | 'freada';
  /** Segundo do trecho. */
  t: number;
  /** A faixa do evento, em segundos do trecho. */
  inicio: number;
  fim: number;
  /** km/h no instante. */
  velocidade: number;
  /** Metros andados desde o início do trecho (para as faixas da estrada). */
  metros: number;
  prefixo: string;
  /** "22:52:38". */
  hora: string;
}

const LARGURA = 640;
const ALTURA = 360;

function carimbo(ctx: CanvasRenderingContext2D, q: QuadroDoExemplo, camera: string): void {
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, 0, LARGURA, 34);
  ctx.fillStyle = '#e8ecf1';
  ctx.font = '500 15px Poppins, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${camera} · ${q.prefixo} · ${q.hora}`, 14, 22);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(q.velocidade)} km/h`, LARGURA - 14, 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff4757';
  ctx.beginPath();
  ctx.arc(LARGURA - 28, 52, 6, 0, Math.PI * 2);
  ctx.fill();
}

/** A câmera frontal: a estrada em perspectiva, as faixas andando com a velocidade e o carro da frente. */
export function desenharEstrada(ctx: CanvasRenderingContext2D, q: QuadroDoExemplo): void {
  const ceu = ctx.createLinearGradient(0, 0, 0, ALTURA);
  ceu.addColorStop(0, '#1b2230');
  ceu.addColorStop(0.45, '#2b3442');
  ceu.addColorStop(0.46, '#2a2d31');
  ceu.addColorStop(1, '#16181b');
  ctx.fillStyle = ceu;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = '#202327';
  ctx.beginPath();
  ctx.moveTo(300, 165);
  ctx.lineTo(340, 165);
  ctx.lineTo(620, ALTURA);
  ctx.lineTo(20, ALTURA);
  ctx.fill();
  ctx.fillStyle = '#d8d27a';
  for (let i = 0; i < 8; i++) {
    const z = (((i * 12 - q.metros) % 96) + 96) % 96;
    const k = 1 - z / 96;
    const y = 165 + 195 * k * k;
    const h = 14 * k * k + 1;
    const w = 2 + 5 * k * k;
    ctx.fillRect(320 - w / 2, y, w, h);
  }
  ctx.strokeStyle = '#cfd3d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(305, 165);
  ctx.lineTo(60, ALTURA);
  ctx.moveTo(335, 165);
  ctx.lineTo(580, ALTURA);
  ctx.stroke();
  // O carro da frente se aproxima até a freada e fica parado depois dela.
  let perto = Math.min(1, Math.max(0.15, (q.t - (q.inicio - 6)) / 6));
  if (q.t > q.fim) {
    perto = 1;
  }
  const cw = 60 + 130 * perto;
  const ch = cw * 0.55;
  const cx = 320 - cw / 2;
  const cy = 175 + 90 * perto;
  ctx.fillStyle = '#5b6472';
  ctx.fillRect(cx, cy, cw, ch);
  ctx.fillStyle = '#8f97a3';
  ctx.fillRect(cx + cw * 0.12, cy + ch * 0.1, cw * 0.76, ch * 0.38);
  ctx.fillStyle = q.t > q.inicio - 1.2 ? '#ff3b47' : '#7a2a30';
  ctx.fillRect(cx + 4, cy + ch * 0.62, cw * 0.16, ch * 0.16);
  ctx.fillRect(cx + cw * 0.8 - 4, cy + ch * 0.62, cw * 0.16, ch * 0.16);
  if (q.t >= q.inicio && q.t <= q.fim) {
    ctx.strokeStyle = '#ff4757';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 40, LARGURA - 12, ALTURA - 46);
  }
  carimbo(ctx, q, 'FRONTAL');
}

/** O que a caixa da detecção diz no instante (vazio quando o motorista está atento). */
export function deteccao(q: Pick<QuadroDoExemplo, 'tipo' | 't' | 'inicio' | 'fim'>): string | null {
  const noEvento = q.t >= q.inicio && q.t <= q.fim;
  if (q.tipo === 'freada') {
    return q.t > q.inicio - 1.6 && q.t < q.inicio ? 'Olhando para o lado' : null;
  }
  if (!noEvento) {
    return null;
  }
  switch (q.tipo) {
    case 'cochilo':
      return `Olhos fechados ${(q.t - q.inicio).toFixed(1).replace('.', ',')} s`;
    case 'celular':
      return 'Celular na mão';
    default:
      return 'Bocejo';
  }
}

/** A câmera da cabine: o motorista em tons de cinza, olhos, boca e celular conforme o evento. */
export function desenharCabine(ctx: CanvasRenderingContext2D, q: QuadroDoExemplo): void {
  ctx.fillStyle = '#14181d';
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = '#1d232a';
  ctx.fillRect(0, 250, LARGURA, 110);
  ctx.strokeStyle = '#2a323b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(320, 420, 150, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  const duracao = Math.max(0.1, q.fim - q.inicio);
  const noEvento = q.t >= q.inicio && q.t <= q.fim;
  const queda =
    q.tipo === 'cochilo' && noEvento ? Math.sin(((q.t - q.inicio) / duracao) * Math.PI) * 34 : 0;
  const lado =
    q.tipo === 'freada' && q.t > q.inicio - 1.6 && q.t < q.inicio
      ? -28
      : q.tipo === 'celular' && noEvento
        ? -10
        : 0;
  const hx = 320 + lado;
  const hy = 150 + queda;
  ctx.fillStyle = '#3a4450';
  ctx.beginPath();
  ctx.ellipse(320, 330, 120, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6d7a88';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 58, 72, 0, 0, Math.PI * 2);
  ctx.fill();

  let aberto = (q.t * 1.3) % 3.1 < 0.12 ? 0.1 : 1;
  if (q.tipo === 'cochilo' && noEvento) {
    aberto = 0.05;
  } else if (q.tipo === 'cochilo' && q.t > q.inicio - 3 && q.t < q.inicio) {
    aberto = 0.4 + 0.6 * Math.abs(Math.sin(q.t * 3));
  } else if (q.tipo === 'celular' && noEvento) {
    aberto = 0.55;
  }
  const olharParaBaixo = q.tipo === 'celular' && noEvento ? 6 : 0;
  ctx.fillStyle = '#0d1014';
  for (const dx of [-22, 22]) {
    ctx.beginPath();
    ctx.ellipse(hx + dx, hy - 10 + olharParaBaixo, 11, Math.max(1, 7 * aberto), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const boca =
    q.tipo === 'bocejo' && noEvento
      ? Math.sin(((q.t - q.inicio) / duracao) * Math.PI * 3) * 0.5 + 0.5
      : 0;
  ctx.beginPath();
  ctx.ellipse(hx, hy + 30, 12, 2 + 16 * boca, 0, 0, Math.PI * 2);
  ctx.fill();
  if (q.tipo === 'celular' && noEvento) {
    ctx.fillStyle = '#9ad0ff';
    ctx.fillRect(hx - 70, hy + 60, 38, 64);
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(hx - 70, hy + 60, 38, 64);
  }

  const texto = deteccao(q);
  const cor = texto ? '#ff4757' : '#3ddc84';
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3;
  ctx.strokeRect(hx - 72, hy - 90, 144, 180);
  ctx.font = '600 14px Poppins, sans-serif';
  ctx.fillStyle = cor;
  ctx.fillText(texto ?? 'Atento', hx - 72, hy - 98);
  carimbo(ctx, q, 'CABINE');
}
