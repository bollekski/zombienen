// Alle Spieltexte. Die Geschichte lebt hier, der Ablauf in main.js.
(() => {
  const BG = (globalThis.BG ??= {});

  // Eine Zeile kann mit `show` ein Hindernis nennen, auf das die Kamera dabei schwenkt.
  const lines = (speaker, ...texts) => texts.map((text) => ({ speaker, text }));
  const showing = (show, parts) => parts.map((line) => ({ ...line, show }));
  const talk = (...parts) => ({ lines: parts.flat() });
  const nela = (...t) => lines('Nela', ...t);
  const juna = (...t) => lines('Juna', ...t);
  const tale = (...t) => lines('Erzählerin', ...t);
  const queen = (...t) => lines('Königin', ...t);
  const letter = (...t) => lines('Duftbrief', ...t);

  const takeOrLeave = {
    prompt: 'Kommt Juna mit?',
    options: [
      { id: 'take', label: 'Flieg mit mir!' },
      { id: 'alone', label: 'Ich schaffe das allein.' },
    ],
  };

  const dialogs = {
    prologue: talk(
      tale('Gestern summte hier ein ganzes Volk. Heute tropft nur noch der Honig.'),
      nela('Hallo? … Ist noch jemand da?', 'Alle Waben zerbrochen. Bis auf die eine, die da drüben leuchtet.'),
    ),
    letter: talk(
      letter('Meine Kleine, wenn du das riechst, bist du noch gesund. Was für ein Glück.'),
      letter('In manchen Bäumen sitzt ein Virus. Wer von ihrem Harz sammelt, wird zur Zombie-Biene. Auch unsere Schwestern. Auch ich spüre es schon.'),
      letter('Sie sind nicht fort. Sie sind krank. Lähme sie mit deinem Stachel und bestäube sie mit Pollen. Dann schlafen sie als Blumen und Farne, bis sie gesund sind.'),
      letter('Ich habe auch die Nachbarvölker gebeten zu helfen. Du bist nicht so allein, wie es riecht.'),
      nela('Zustechen, bestäuben, gärtnern. Gut. Ich habe ohnehin nichts anderes vor.'),
    ),
    tutorialDone: talk(
      tale('Wo eben noch der Zombie klebte, wippt nun eine Blume. Wenn man ganz still ist, hört man sie schnarchen.'),
      nela('Es wirkt! Schlaf gut, Schwester. Ich hole die anderen.'),
    ),
    level1: talk(nela('Die Lichtung sieht aus wie immer. Büsche, Sonne, Gänseblümchen.', 'Nur das Summen klingt falsch.')),
    level2: talk(nela('So viele Blüten. Eigentlich wäre heute ein guter Sammeltag gewesen.')),
    level3: talk(nela('Brombeeren. Lecker im Sommer, gemein an den Flügeln.')),
    level4: talk(
      nela('Riechst du das? Nein, du riechst das nicht, du bist ja ich.'),
      showing('sickTree', nela('Dieser Baum ist krank. Glüht er auf, kommt gleich ein Sporenring. Dem weiche ich besser aus.')),
    ),
    level5: talk(nela('Dahinter beginnt der Laubwald.', 'Und da schimpft jemand. Sehr laut. Das klingt gesund!')),
    // Wer den Waldrand noch einmal besucht, bringt Juna schon mit.
    level5Again: talk(
      nela('Der Waldrand. Hier hast du damals geschimpft.'),
      juna('Zu Recht! Und ich habe noch ein paar Wörter übrig.'),
    ),
    level6: talk(nela('Unter den Buchen ist es still. Zu still für so viele dicke Brummer.')),
    level7: talk(nela('Der Bach. Nasse Flügel sind schwere Flügel. Lieber nicht hindurch trödeln.')),
    level8: talk(nela('Hier stehen die kranken Bäume dicht an dicht. Aus diesem Harz kam alles.')),
    level9: talk(nela('Regen und Böen. Keine vernünftige Biene fliegt bei so einem Wetter.', 'Gut, dass heute niemand Vernunft verlangt.')),
    level10: talk(nela('Der letzte Baum. Dahinter liegt unser Nest, der Kreis ist fast zu.', 'Und vor ihm … die Königin.')),

    moos: talk(
      lines('Moos', 'Tag. Ich bin Moos. Mein Volk wohnt in einem alten Stiefel. Frag nicht.'),
      lines('Moos', 'Unsere Königin sagt, das Virus sitzt nur in bestimmten Bäumen. Fass ihr Harz nicht an.'),
      lines('Moos', 'Hier, mein Reservebeutel. Mehr Pollen, größere Wolke. Riecht nur ein bisschen nach Stiefel.'),
    ),
    bernstein: talk(
      lines('Bernstein', 'Kind! Du bist ja nur noch Flügel und Fühler. Hast du gegessen?'),
      showing('sickTree', lines('Bernstein', 'Der kranke Baum dort hat erst geweint, dann geklebt. Unsere Sammlerinnen hielten das für ein Geschenk.')),
      lines('Bernstein', 'Nimm von meinem Honig. Er gibt dir ein Herz mehr. Widerspruch zwecklos.'),
    ),
    distel: talk(
      lines('Distel', 'Distel. Ich rede nicht viel. Ich steche.'),
      lines('Distel', 'Die Kranken erinnern sich nicht an uns. Verwandelte schon. Sie drehen sich zur Sonne.'),
      lines('Distel', 'Ich zeig dir, wie man den Stachel schärft. Länger, fester. So. Jetzt geh.'),
    ),
    tau: talk(
      lines('Tau', 'Ich bin Tau. Ich habe im Regen geübt, weil sonst keiner da war, um mir abzusagen.'),
      lines('Tau', 'Dein Baum, der erste von allen, steht gleich beim Nest. Heilt er, atmen die anderen auf.'),
      lines('Tau', 'Schüttel die Flügel so, siehst du? Schneller fliegen, schneller ausweichen.'),
    ),

    junaMeet: {
      lines: [
        juna('Weg da! Kusch! Ich habe einen Stachel und eine sehr schlechte Laune!'),
        nela('Du bist gesund!'),
        juna('Gesund, hungrig und umzingelt. Ich bin Juna. Der Fühler war schon vorher so.', 'Du verwandelst die in Blumen? Das ist das Verrückteste, was ich heute gehört habe. Ich will mit.'),
      ].flat(),
      choice: takeOrLeave,
    },
    junaAgain: {
      lines: juna('Ach, schau an. Zufällig bin ich auch hier. Ganz zufällig. Seit Stunden.', 'Mein Angebot steht: ich steche, du nimmst den Ruhm.'),
      choice: takeOrLeave,
    },
    junaTake: talk(
      juna('Ha! Das wirst du nicht bereuen. Höchstens ein bisschen.'),
      nela('Bleib dicht bei mir.'),
      juna('Du bei mir! … Gut. Beide bei beiden.'),
    ),
    junaAlone: talk(
      juna('Allein. Klar. Ich wollte sowieso gerade hier sitzen und ganz laut zufrieden sein.'),
      juna('Falls du es dir überlegst: Ich fliege schon mal voraus.'),
    ),
    junaFinal: talk(
      juna('Du hast doch nicht geglaubt, dass ich dich da allein reinfliegen lasse?'),
      nela('Sie ist meine Königin, Juna.'),
      juna('Dann holen wir sie zurück. Zusammen. Und keine Widerrede, ich habe extra das Halstuch gerichtet.'),
    ),

    friend5: talk(
      juna('Wir haben gewonnen! Hast du gesehen, wie ich … na ja, wie du … also wir!'),
      nela('Ich habe es gesehen. Danke, Juna.'),
      juna('Bedankt hat sich bei mir schon lange niemand mehr. Mach das ruhig öfter.'),
    ),
    friend6: talk(
      juna('Mein Volk sagt, ich rede zu viel.'),
      nela('Stimmt.'),
      juna('He!'),
      nela('Hör nicht auf. In meinem Nest war es so still.'),
    ),
    friend7: talk(
      nela('Warum hat dich die Krankheit verschont?'),
      juna('Ich sollte Harz holen. Ich habe stattdessen ein Nickerchen gemacht.', 'Als ich aufwachte, war alles anders. Seitdem schlafe ich schlecht.'),
      nela('Heute Nacht halte ich Wache.'),
    ),
    friend8: talk(
      juna('Als du vorhin fast … also, ich hatte kurz Angst. Nur kurz.'),
      nela('Du hast geschrien.'),
      juna('Taktisches Summen. Pass trotzdem auf dich auf, ja? Ich habe nur eine von dir.'),
    ),
    friend9: talk(
      juna('Wenn das alles vorbei ist … wo fliegst du dann hin?'),
      nela('Nach Hause. Kommst du mit?'),
      juna('Gibt es da Frühstück?'),
      nela('Es wird welches geben.'),
    ),
    friend10: talk(
      queen('… Kleine? Ich hatte einen sehr seltsamen Traum.'),
      juna('Sie spricht! Aus der Sonnenblume! Mach einen Knicks!'),
      nela('Komm. Der letzte Flug ist kurz. Wir sind gleich daheim.'),
    ),

    homecoming: talk(
      tale('Der Kreis ist geschlossen. Und das Nest … das Nest ist wieder ganz.'),
      tale('Alle, die als Blumen schliefen, sind erwacht. Wabe für Wabe haben sie ihr Zuhause neu gebaut.'),
      nela('Schau dir das an, Juna.'),
      juna('Ich schaue. Ich suche das Frühstück.'),
    ),
    queenHealed: talk(
      queen('Da bist du ja. Ich habe als Sonnenblume hervorragend geschlafen.'),
      queen('Du bist allein losgeflogen und kommst mit einem ganzen Volk zurück. Und mit ihr.'),
      juna('Juna, Majestät. Ich habe hauptsächlich Kommentare beigesteuert.'),
      nela('Sie hat viel mehr getan. Sie ist meine beste Freundin.'),
      queen('Dann bekommt sie die Wabe neben deiner.'),
    ),
    ending: talk(
      juna('Nela? Du hast das vorhin gesagt. Beste Freundin.'),
      nela('Habe ich.'),
      juna('Gut. Nur damit du es weißt: Du bist auch meine. Schon seit dem zweiten Zombie.'),
      nela('Bleibst du?'),
      juna('Versuch mal, mich loszuwerden.'),
    ),
    // Jede Rückkehrerin sagt eine dieser Zeilen.
    resident: talk(lines('Rückkehrerin',
      'Ich war ein Mohn! Mir ist immer noch ganz rot zumute.',
      'Als Farn hat man viel Zeit zum Nachdenken. Ich habe nichts davon genutzt.',
      'Danke, Nela. Wirklich. Ich habe dir die schönste Wabe geputzt.',
      'Hab ich dich gebissen? Entschuldige. Das bin sonst nicht ich.',
      'Die Bienen der anderen Völker kommen nächste Woche zum Honigfest.',
      'Ich baue, du ruhst dich aus. Abgemacht?',
    )),
  };

  const barks = {
    follow: ['Ich bin direkt hinter dir. Meistens.', 'Sind wir schon da?', 'Schöne Gegend. Bisschen viele Zombies.'],
    sting: ['Nimm das!', 'Pieks!', 'Einer für das Halstuch!', 'Stillhalten, es ist Medizin!'],
    transform: ['Schlaf gut!', 'Ein Blümchen mehr!', 'Gärtnerin Juna, zu Diensten.'],
    lowHp: ['Aua. Ich brauche gleich eine Pause.', 'Nur ein Kratzer. Ein großer.', 'Das gibt eine Beule. Eine heldenhafte.', 'He! Das war mein guter Flügel!'],
    dazed: [
      'Ich sehe … Sternchen … hübsch …', 'Ich lege mich nur kurz hin.', 'Wer hat die Wiese gedreht?',
      'Flieg weiter, ich zähle hier die Grashalme.', 'Fünf Sekunden. Höchstens fünf.',
    ],
    recovered: [
      'Wieder da! Habt ihr mich vermisst?', 'So. Wo waren wir?', 'Ausgeruht und beleidigt. Weiter geht es!',
      'Der Fühler war schon vorher so. Wirklich.', 'Das zählt nicht, ich war abgelenkt.',
    ],
    queen: ['Oh. Die ist aber groß.', 'Majestät ist wach. Und schlecht gelaunt.', 'Zusammen, Nela. Jetzt gilt es.'],
  };

  // Figur hinter jedem Sprechernamen; die Erzählerin hat kein Porträt.
  const portraits = {
    Nela: 'nela', Juna: 'juna', Moos: 'moos', Bernstein: 'bernstein', Distel: 'distel', Tau: 'tau',
    'Königin': 'queen', Duftbrief: 'queen', 'Rückkehrerin': 'resident2', 'Erzählerin': null,
  };

  const upgrades = {
    bigPollen: 'Großer Pollenbeutel: mehr Vorrat, größere Wolke',
    extraHeart: 'Bernsteins Honig: ein Herz mehr',
    longSting: 'Geschärfter Stachel: mehr Reichweite und Wirkung',
    swiftWings: 'Flinke Flügel: schneller fliegen, öfter ausweichen',
  };

  BG.story = { dialogs, barks, portraits, upgrades };
})();
