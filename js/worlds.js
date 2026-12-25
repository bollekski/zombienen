// Die fünf Welten: Reihenfolge, Volk, Endgegner und der Weg auf der Karte.
//
// subtitle steht auf der Waldkarte, freedSubtitle nach der Befreiung. levels: Plätze in BG.levels. map in Karteneinheiten, route hat einen Punkt je Level,
// nest steht nur dort, wo Nela zu Hause ist.
(() => {
  const BG = (globalThis.BG ??= {});

  const at = (x, y) => ({ x, y });

  BG.worlds = [
    {
      id: 'clearing', name: 'Die Lichtung', subtitle: 'Sonne, Büsche, Gänseblümchen. Nur das Summen klingt falsch.',
      freedSubtitle: 'Sonne, Büsche, Gänseblümchen. Und das Summen klingt wieder richtig.',
      people: 'Bienen', boss: 'queen', levels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      // Der Weg läuft einmal um das Nest. Er wechselt ständig Richtung und Abstand,
      // damit ein Ausschnitt der Karte das nicht verrät.
      map: {
        width: 3100, height: 2400, nest: at(1500, 1150),
        route: [
          at(1760, 870), at(2240, 1030), at(2660, 820), at(2600, 1400), at(2080, 1560),
          at(1900, 2050), at(1320, 1860), at(760, 1960), at(500, 1290), at(1010, 660),
        ],
      },
    },
    {
      id: 'broadleaf', name: 'Der Laubwald', subtitle: 'Alte Eichen, dicke Panzer, schlechte Manieren.',
      freedSubtitle: 'Alte Eichen, dicke Panzer, neuerdings gute Manieren.',
      people: 'Käfer', boss: 'stagKing', levels: [10, 11, 12, 13],
      // Eine Spirale nach innen: Die Burg steht mitten im Wald.
      map: { width: 1700, height: 1300, nest: null, route: [at(260, 1020), at(1360, 1040), at(1260, 290), at(740, 600)] },
    },
    {
      id: 'river', name: 'Der Fluss', subtitle: 'Hier ist alles in Bewegung, auch das, was stillhalten sollte.',
      freedSubtitle: 'Hier ist alles in Bewegung, und keiner verfolgt mehr jemanden.',
      people: 'Libellen und Wasserläufer', boss: 'dragonMother', levels: [14, 15, 16, 17],
      // Flussabwärts, von Ufer zu Ufer.
      map: { width: 2200, height: 1000, nest: null, route: [at(260, 300), at(820, 720), at(1380, 280), at(1920, 690)] },
    },
    {
      id: 'conifer', name: 'Der Nadelwald', subtitle: 'Es riecht nach Harz. Ausgerechnet.',
      freedSubtitle: 'Es riecht nach Harz. Nur noch nach dem guten.',
      people: 'Wespen und Borkenkäfer', boss: 'waspQueen', levels: [18, 19, 20, 21],
      // Serpentinen den Hang hinauf.
      map: { width: 1200, height: 1800, nest: null, route: [at(270, 1560), at(930, 1220), at(280, 830), at(700, 320)] },
    },
    {
      id: 'moor', name: 'Das Moor', subtitle: 'Wer hier ein Licht sieht, sollte ihm nicht einfach folgen.',
      freedSubtitle: 'Wer hier ein Licht sieht, darf ihm jetzt getrost folgen.',
      people: 'Mücken und Glühwürmchen', boss: 'moonMoth', levels: [22, 23, 24, 25],
      // Eine Sichel wie der Mond über dem Teich.
      map: { width: 1700, height: 1200, nest: null, route: [at(1240, 190), at(520, 300), at(440, 880), at(1160, 980)] },
    },
  ];
})();
