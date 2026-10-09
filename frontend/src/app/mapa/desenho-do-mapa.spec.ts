import { desenhoComLeaflet } from './desenho-do-mapa';

describe('Mapa com Leaflet e OpenStreetMap (025, ADR-028)', () => {
  it('desenha linhas, pontos e veículos sem HTML nos textos, com a atribuição do OpenStreetMap', () => {
    const elemento = document.createElement('div');
    document.body.appendChild(elemento);
    const cliques: string[] = [];
    const desenho = desenhoComLeaflet(elemento, {
      aoClicarNoVeiculo: (id) => cliques.push(id),
      aoFalharOFundo: () => undefined,
    });

    desenho.desenhar(
      [
        {
          codigo: '101',
          cor: '#e11d2e',
          apagada: false,
          pontos: [
            { latitude: -19.942, longitude: -44.039, chegada: false, dica: 'Praça <b>1</b>' },
            { latitude: -20.258, longitude: -43.801, chegada: true, dica: 'Portaria · Chegada' },
          ],
        },
      ],
      [{ id: 'v010', prefixo: '1001', latitude: -20.126, longitude: -43.9, selecionado: true }],
    );
    desenho.ajustar([
      [-19.942, -44.039],
      [-20.258, -43.801],
    ]);
    desenho.centralizar(-20.126, -43.9);

    expect(elemento.querySelector('.leaflet-control-attribution')!.textContent).toContain(
      '© OpenStreetMap',
    );
    const veiculo = elemento.querySelector<HTMLElement>('.mv-veiculo-no-mapa')!;
    expect(veiculo.textContent).toBe('1001');
    expect(veiculo.classList).toContain('selecionado');
    expect(elemento.querySelector('.mv-ponto-de-chegada')).not.toBeNull();
    expect(elemento.querySelectorAll('path.leaflet-interactive').length).toBeGreaterThan(0);
    expect(elemento.querySelector('b')).toBeNull();

    veiculo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(cliques).toEqual(['v010']);

    desenho.destruir();
    elemento.remove();
  });
});
