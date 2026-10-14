import { TextosDaImportacao } from '../importacao/importacao';

const motoristas = (n: number) => `${n} ${n === 1 ? 'motorista' : 'motoristas'}`;

/** Os textos da importação da planilha de motoristas (demanda 012b, RN-1, RN-9 e RN-11; título e faixas da 037c). */
export const TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS: TextosDaImportacao = {
  titulo: 'Importar planilha de motoristas',
  apresentacao: 'Você não precisa digitar tudo: o sistema lê a planilha que você já usa.',
  grandeDemais:
    'A planilha passa de 5 MB. Apague as colunas que não são dos motoristas ou envie um CSV.',
  novos: (n) => `${motoristas(n)} ${n === 1 ? 'novo' : 'novos'}`,
  cadastrados: (n) => `${motoristas(n)} ${n === 1 ? 'cadastrado' : 'cadastrados'}`,
  botao: (n) => `Importar ${motoristas(n)}`,
  nenhumNovo: 'Nenhum motorista novo para importar.',
  marcas: {
    sem_data: {
      texto: (n) => `${n} com documento sem data — completar depois`,
      atencao: false,
      rotulo: () => 'sem data de documento',
      detalhe: 'completar depois',
    },
    nao_pode_dirigir: {
      texto: (n) => `${n} ${n === 1 ? 'vai' : 'vão'} entrar como “Não pode dirigir”`,
      atencao: true,
    },
  },
  rotaDaFicha: (id) => ['/cadastros/motoristas', id],
};
