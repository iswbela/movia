import { LinhaDeDocumento } from './documento';

/** Os tipos do catálogo padrão, sem documento, como a API devolve no passo Documentos do novo (011c). Só para testes. */
function semDocumento(
  tipos: string[],
  prefixo: string,
  protegido: (tipo: string) => boolean,
): LinhaDeDocumento[] {
  return tipos.map((tipo, i) => ({
    tipoId: `${prefixo}${i}`,
    tipo,
    obrigatorio: true,
    aberturaRegistrada: protegido(tipo),
    documentoId: null,
    validade: null,
    situacao: 'SEM_DATA',
    diasParaVencer: null,
    temArquivo: false,
    arquivoNome: null,
    versao: null,
  }));
}

export const TIPOS_DE_VEICULO: LinhaDeDocumento[] = semDocumento(
  ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'],
  't',
  (tipo) => tipo === 'CRLV',
);

export const TIPOS_DE_MOTORISTA: LinhaDeDocumento[] = semDocumento(
  ['CNH', 'Curso de transporte coletivo', 'Exame toxicológico'],
  'm',
  () => true,
);

/** A parte "dados" do envio multipart do painel (011c). */
export async function dadosDoEnvio(corpo: unknown): Promise<Record<string, unknown>> {
  return JSON.parse(await ((corpo as FormData).get('dados') as Blob).text());
}
