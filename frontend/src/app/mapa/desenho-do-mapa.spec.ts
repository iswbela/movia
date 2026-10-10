import { afastarSobrepostos, desenhoComLeaflet } from './desenho-do-mapa';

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
      [
        {
          cliente: 'Mineração Pedra Alta',
          latitude: -20.258,
          longitude: -43.801,
          apagada: false,
          dica: 'Portaria — Mineração Pedra Alta · Linhas 101 e 102',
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
    // A portaria é um marcador só, com o nome do cliente sempre à vista.
    const portarias = elemento.querySelectorAll<HTMLElement>('.mv-ponto-de-chegada');
    expect(portarias).toHaveLength(1);
    expect(portarias[0].title).toBe('Portaria — Mineração Pedra Alta · Linhas 101 e 102');
    expect(elemento.querySelector('.mv-rotulo-da-portaria')!.textContent).toBe(
      'Mineração Pedra Alta',
    );
    expect(elemento.querySelectorAll('path.leaflet-interactive').length).toBeGreaterThan(0);
    expect(elemento.querySelector('b')).toBeNull();

    veiculo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(cliques).toEqual(['v010']);

    desenho.destruir();
    elemento.remove();
  });
});

describe('Prefixos dos veículos que se sobrepõem (polimento do Mapa)', () => {
  it('o primeiro fica no lugar e o vizinho desce para a vaga livre', () => {
    // O 1001 e o 1002 no começo da volta: quase no mesmo pixel.
    expect(
      afastarSobrepostos([
        [100, 100],
        [110, 104],
      ]),
    ).toEqual([0, 28]);
  });

  it('um terceiro no mesmo lugar sobe; os distantes não mexem', () => {
    expect(
      afastarSobrepostos([
        [100, 100],
        [100, 100],
        [100, 100],
        [300, 100],
        [100, 200],
      ]),
    ).toEqual([0, 28, -28, 0, 0]);
  });

  it('no mapa, o segundo prefixo é desenhado mais abaixo', () => {
    const elemento = document.createElement('div');
    document.body.appendChild(elemento);
    const desenho = desenhoComLeaflet(elemento, {
      aoClicarNoVeiculo: () => undefined,
      aoFalharOFundo: () => undefined,
    });

    desenho.desenhar(
      [],
      [],
      [
        { id: 'v010', prefixo: '1001', latitude: -20.258, longitude: -43.801, selecionado: false },
        {
          id: 'v011',
          prefixo: '1002',
          latitude: -20.2581,
          longitude: -43.8011,
          selecionado: false,
        },
      ],
    );

    const prefixos = Array.from(elemento.querySelectorAll<HTMLElement>('.mv-veiculo-no-mapa'));
    expect(prefixos.map((p) => p.textContent)).toEqual(['1001', '1002']);
    // O Leaflet põe a âncora na margem: −12 px no lugar, −12 + 28 px quando desce.
    expect(prefixos.map((p) => p.style.marginTop)).toEqual(['-12px', '16px']);

    desenho.destruir();
    elemento.remove();
  });
});
