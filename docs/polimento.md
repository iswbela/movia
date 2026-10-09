# Polimento

Detalhes visuais, textos finos e casos de borda deixados para depois pela trilha rápida (`docs/plano-acelerado.md`, seção 8).

| Tela | O que falta | Origem |
|---|---|---|
| Início | Conferir a tela contra o `Mapa.html` do editor de design (a 019a usou a exportação local `Painel v2.dc.html`, porque o conector não estava disponível) | 019a |
| Início | Nomes em negrito nas frases de "Precisa de você" ("Ônibus **1011**", "**Rogério Campos**") e botão vermelho no primeiro item, como no design | 019a |
| Início | Grade de 4 colunas fixas em "Precisa de você" (hoje se ajusta à largura) | 019a |
| Início | Para a manutenção, sem o cartão Motoristas, sobra um espaço na linha de Frota e Alertas | 019a |
| Início | Links "ver todos" (Alertas, com a 016a), "medições" e "contas" no título dos cartões; "atualiza sozinho" e a atualização periódica | 019a |
| Início | Versão de celular fiel ao design | 019a |
| Início | "Bom dia" vale de 00:00 a 11:59 pela regra da demanda; na madrugada talvez "Boa noite" | 019a |
| Início | Ao entrar, `GET /api/inicio` é chamado duas vezes (carregamento e tela); aproveitar a primeira resposta | 019a |
| Alertas | Conferir o layout lado a lado com `Alertas.dc.html` (pesos de fonte, espaçamentos, fundo da linha); dica "Em breve" dos chips de categoria só no passar do mouse | 016a |
| Alertas | Versão de celular e a barra inferior com "Alertas" (004, P-2) | 016a |
| Alertas | O sino consulta `GET /api/alertas/total` a cada página aberta; se pesar, juntar com a conferência da sessão | 016a |
| Alertas | Quadro "Como funciona": o texto do Vencido sem "as já escaladas viram alerta na escala" até a escala existir (015a) | 016a |
