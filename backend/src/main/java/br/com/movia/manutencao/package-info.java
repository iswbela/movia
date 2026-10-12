/**
 * Manutenção: ordens de serviço e plano preventivo. A 024 trouxe o kanban, o detalhe e o plano; a
 * 024b, as ações sobre a OS (mover, concluir com custos e km, cancelar e reabrir como retrabalho), a
 * ligação da OS com os itens do plano e o histórico da OS. A frota usa a API pública
 * {@link br.com.movia.manutencao.OnibusNaOficina} para a situação "Na oficina" da lista, da ficha e do
 * Início, {@link br.com.movia.manutencao.ProximaPreventiva} para a coluna "Próxima preventiva" da lista,
 * {@link br.com.movia.manutencao.ManutencaoDaFrota} para o filtro Manutenção e o "Só com pendência" (037a),
 * e ouve {@link br.com.movia.manutencao.KmInformadoNaConclusao} para atualizar o km do ônibus. As
 * preventivas vencidas e próximas entram na tela de Alertas pela interface
 * {@link br.com.movia.documentos.FonteDeAlertas}, que o módulo implementa (017a). O módulo
 * lê o prefixo, o km atual e o ativo do ônibus por junção no banco, sem depender da frota.
 */
package br.com.movia.manutencao;
