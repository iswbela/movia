import { SITUACAO_VAZIA, SituacaoDocumental } from '../documentos/documento';
import { CargoDaLista, CargoDoOperador, MotoristaDaLista } from './motorista';

/**
 * Os 31 motoristas fictícios da Irmãos Lessa, como a API da lista devolve. Mesma origem e mesmos ids
 * do seed local (scripts/gerar_seed_motoristas.py, a partir de docs/design/dados-ficticios.json).
 * Só para testes.
 */
const CADASTRO: Omit<MotoristaDaLista, 'situacaoDocumental' | 'cargo'>[] = [
  { id: 'd7f9f5b4-ee31-5708-b20b-6234960768ad', nome: 'Ademir Pereira', telefone: '31900001001', cnhCategoria: 'D', admissao: '2011-09-05', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '4c0d06c1-4817-55fc-b80e-2a14f068c26c', nome: 'Cícero Valadares', telefone: '31900001002', cnhCategoria: 'E', admissao: '2014-07-28', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '6a1ce99d-a1e1-5b70-add0-967a29c5ccc1', nome: 'Fernando Martins', telefone: '31900001003', cnhCategoria: 'D', admissao: '2025-07-19', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '81de6791-adfa-53a8-9ec2-8359db034102', nome: 'Gustavo Araújo', telefone: '31900001004', cnhCategoria: 'E', admissao: '2010-07-09', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'bd02a7a1-0861-5dcd-addf-520801be2ed9', nome: 'Reginaldo Tavares', telefone: '31900001005', cnhCategoria: 'D', admissao: '2022-05-08', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '4eac52fe-8bd4-5167-9f18-f282e20b7ca4', nome: 'Elaine Fonseca', telefone: '31900001006', cnhCategoria: 'E', admissao: '2012-12-25', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '4f72fc73-f161-54ad-9545-6624051df927', nome: 'José Rezende', telefone: '31900001007', cnhCategoria: 'D', admissao: '2024-03-22', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '70a82ecf-3983-58d1-a2bf-00a21777a601', nome: 'Joaquim Nascimento', telefone: '31900001008', cnhCategoria: 'D', admissao: '2015-04-17', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '9607d0b6-0e22-5623-97a7-b44a42f3c448', nome: 'Rogério Campos', telefone: '31900001009', cnhCategoria: 'D', admissao: '2012-09-24', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '5460f0ec-d9ae-501c-9054-a9519113c09f', nome: 'Ricardo Vieira', telefone: '31900001010', cnhCategoria: 'D', admissao: '2008-12-08', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'd3697737-a791-566a-9b06-7a938a140f6e', nome: 'Rodrigo Pinto', telefone: '31900001011', cnhCategoria: 'D', admissao: '2017-11-06', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '8c9f005a-9ebd-5e17-9e09-b84c4a807ded', nome: 'Marcos Nogueira', telefone: '31900001012', cnhCategoria: 'D', admissao: '2011-05-20', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'd7802153-ba07-561c-a7fe-2204f40a99e9', nome: 'Kátia Dias', telefone: '31900001013', cnhCategoria: 'D', admissao: '2019-09-21', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '27d99f70-6211-52a2-97ea-d02f502bf9c9', nome: 'Caio Barros', telefone: '31900001014', cnhCategoria: 'E', admissao: '2025-10-04', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'd91142e5-9de9-5ce8-91ab-aad0589c7a03', nome: 'Robson Bittencourt', telefone: '31900001015', cnhCategoria: 'D', admissao: '2022-01-11', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '4d26ccad-62f5-5df3-84c3-ede03a0afa3a', nome: 'Leandro Fernandes', telefone: '31900001016', cnhCategoria: 'D', admissao: '2025-06-19', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '025833ff-2964-5932-b694-12c4e0f30a7c', nome: 'Márcio Costa', telefone: '31900001017', cnhCategoria: 'E', admissao: '2012-02-10', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '54aefc52-550c-5eb9-8414-3949410caad2', nome: 'Sabrina Silva', telefone: '31900001018', cnhCategoria: 'E', admissao: '2018-01-10', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'cacf450c-ba1b-5ad4-b042-cbfd49b47cb7', nome: 'Vinícius Lima', telefone: '31900001019', cnhCategoria: 'D', admissao: '2016-02-03', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'b79512ef-852f-5657-a177-0d108ae249f2', nome: 'Bruno Carvalho', telefone: '31900001020', cnhCategoria: 'D', admissao: '2014-11-04', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'ca24aac7-0226-55a7-bfc2-885263e61a7d', nome: 'Ronaldo Cavalcante', telefone: '31900001021', cnhCategoria: 'D', admissao: '2024-02-04', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '29434a05-27d4-55bd-98ab-8f8477ba6805', nome: 'Valdir Machado', telefone: '31900001022', cnhCategoria: 'E', admissao: '2016-04-04', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'ab56faff-d69e-5121-b0b2-a078d63f05ec', nome: 'Thiago Santos', telefone: '31900001023', cnhCategoria: 'E', admissao: '2010-06-01', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'aa7d4f5a-5a81-5106-8b52-e7c7c34cd7e4', nome: 'Paulo Barbosa', telefone: '31900001024', cnhCategoria: 'D', admissao: '2024-01-15', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'b742f945-e924-5255-a8ea-2ae224937869', nome: 'Hélio Correia', telefone: '31900001025', cnhCategoria: 'D', admissao: '2020-11-20', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '8ad1f48a-1688-5d73-a5de-5dfc9e15beee', nome: 'Wellington Teixeira', telefone: '31900001026', cnhCategoria: 'D', admissao: '2024-08-14', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '0cf5ef05-c1db-5fdb-9067-37818c43d9d2', nome: 'Luiz Batista', telefone: '31900001027', cnhCategoria: 'D', admissao: '2021-10-04', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'd19c2c24-ce08-538e-9aca-260e06ebcd76', nome: 'Sérgio Quintino', telefone: '31900001028', cnhCategoria: 'D', admissao: '2012-01-23', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'c6adea1a-8788-5d49-9551-e559478801d9', nome: 'Adriano Gomes', telefone: '31900001029', cnhCategoria: 'D', admissao: '2012-06-28', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: '2eb0dd24-3eda-5436-8ced-220aeede45b3', nome: 'Anderson Rodrigues', telefone: '31900001030', cnhCategoria: 'D', admissao: '2023-09-26', ativo: true, desativadoEm: null, motivoDesativacao: null },
  { id: 'b97519ed-086e-5145-a213-c6f3c4898aad', nome: 'Rafael Freitas', telefone: '31900001031', cnhCategoria: 'D', admissao: '2010-10-02', ativo: true, desativadoEm: null, motivoDesativacao: null },
];

/** Rogério Campos não pode dirigir: exame toxicológico vencido em 05/10/2026, como no seed (011b). */
export const SITUACAO_DO_ROGERIO: SituacaoDocumental = {
  indisponivel: true,
  vencidos: [{ tipo: 'Exame toxicológico', validade: '2026-10-05' }],
  semData: [],
};

/** Os cargos padrão de todo cliente (051a, RN-3), como GET /api/motoristas/cargos devolve. */
export const CARGOS_DE_TESTE: CargoDaLista[] = [
  { id: 'cargo-motorista', nome: 'Motorista', padrao: true, codigoPadrao: 'motorista', ativos: 31 },
  { id: 'cargo-mecanico', nome: 'Mecânico', padrao: true, codigoPadrao: 'mecanico', ativos: 0 },
];

export const CARGO_MOTORISTA: CargoDoOperador = {
  id: 'cargo-motorista',
  nome: 'Motorista',
  padrao: 'motorista',
};

export const CARGO_MECANICO: CargoDoOperador = { id: 'cargo-mecanico', nome: 'Mecânico', padrao: 'mecanico' };

/** Todos os motoristas da massa têm o cargo Motorista (051a, RN-9). */
export const MOTORISTAS_DE_TESTE: MotoristaDaLista[] = CADASTRO.map((m) => ({
  ...m,
  cargo: CARGO_MOTORISTA,
  situacaoDocumental: m.nome === 'Rogério Campos' ? SITUACAO_DO_ROGERIO : SITUACAO_VAZIA,
}));
