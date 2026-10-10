/**
 * Documentos com validade de veículos, motoristas, empresas e contratos (demandas 011a a 011c):
 * tipos e faixas de severidade como configuração por empresa, situação calculada na leitura,
 * arquivos em object storage e registro de abertura dos arquivos protegidos (ADR-024 e ADR-025).
 * Os donos são referenciados por id: quem conhece o dono (frota, motoristas) confere que ele existe
 * e chama esta API. A tela de Alertas soma os alertas de outros módulos pela interface
 * {@link br.com.movia.documentos.FonteDeAlertas} (017a: as preventivas da manutenção).
 */
package br.com.movia.documentos;
