import { TextosDaImportacao } from '../importacao/importacao';

const onibus = (n: number) => `${n} ônibus`;

/** Os textos da importação da planilha da frota (demanda 012, RN-4, RN-17 e RN-18; título e faixas da 037c). */
export const TEXTOS_DA_IMPORTACAO_DE_ONIBUS: TextosDaImportacao = {
  titulo: 'Importar planilha da frota',
  apresentacao: 'Você não precisa digitar tudo: o sistema lê a planilha que você já usa.',
  grandeDemais: 'A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV.',
  novos: (n) => `${onibus(n)} ${n === 1 ? 'novo' : 'novos'}`,
  cadastrados: (n) => `${onibus(n)} ${n === 1 ? 'cadastrado' : 'cadastrados'}`,
  botao: (n) => `Importar ${onibus(n)}`,
  nenhumNovo: 'Nenhum ônibus novo para importar.',
  marcas: {
    sem_data: {
      texto: (n) => `${n} com documento sem data — completar depois`,
      atencao: false,
      rotulo: () => 'sem data de documento',
      detalhe: 'completar depois',
    },
    parado: {
      texto: (n) => `${n} ${n === 1 ? 'vai entrar parado' : 'vão entrar parados'} por documento`,
      atencao: true,
    },
  },
  rotaDaFicha: (id) => ['/cadastros/onibus', id],
};
