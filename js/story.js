// Alle Spieltexte. Die Geschichte lebt hier, der Ablauf in main.js.
//
// Bis Level 10 ahnt niemand, dass der Weg der Lichtung zum Nest zurückführt: Kein Text davor deutet es an.
// Die vier anderen Welten kommen in beliebiger Reihenfolge, ihre Texte setzen keine andere Welt voraus.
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
  const says = (speaker) => (...t) => lines(speaker, ...t);
  const letter = (...t) => lines('Duftbrief', ...t);

  const tau = says('Tau');
  const eichel = says('Eichel');
  const welle = says('Welle');
  const zimt = says('Zimt');
  const funke = says('Funke');
  const stagKing = says('Hirschkönig');
  const dragonMother = says('Libellenmutter');
  const waspQueen = says('Wespenkönigin');
  const moonMoth = says('Mondmotte');

  const takeOrLeave = {
    prompt: 'Kommt Juna mit?',
    options: [
      { id: 'take', label: 'Flieg mit mir!' },
      { id: 'alone', label: 'Ich schaffe das allein.' },
    ],
  };

  const nest = {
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
  };

  // Auftakt je Level, kurz genug, dass niemand ihn wegdrückt.
  const intros = {
    'intro:meadow': talk(nela('Die Lichtung sieht aus wie immer. Büsche, Sonne, Gänseblümchen.', 'Nur das Summen klingt falsch.')),
    'intro:daisies': talk(nela('So viele Blüten. Eigentlich wäre heute ein guter Sammeltag gewesen.', 'Da hinten summt eine schneller als die anderen.')),
    'intro:brambles': talk(nela(
      'Nackte Erde und Brombeeren. Lecker im Sommer, gemein an den Flügeln.',
      'Eine da drüben trägt noch ihre Ammenschürze. Sie weckt die Gelähmten wieder auf. Aus Gewohnheit, nehme ich an.',
    )),
    'intro:hazel': talk(
      nela('Riechst du das? Nein, du riechst das nicht, du bist ja ich.'),
      showing('sickTree', nela('Dieser Baum ist krank. Glüht er auf, kommt gleich ein Sporenring. Dem weiche ich besser aus.')),
    ),
    'intro:edge': talk(nela('Dahinter beginnen die Bäume.', 'Und da schimpft jemand. Sehr laut. Das klingt gesund!')),
    // Wer den Waldrand noch einmal besucht, bringt Juna schon mit.
    'introAgain:edge': talk(
      nela('Der Waldrand. Hier hast du damals geschimpft.'),
      juna('Zu Recht! Und ich habe noch ein paar Wörter übrig.'),
    ),
    'intro:forest': talk(nela('Unter den Buchen ist es still. Zu still für so viele dicke Brummer.')),
    'intro:brook': talk(nela('Ein Bach. Nasse Flügel sind schwere Flügel. Lieber nicht hindurch trödeln.')),
    'intro:sickgrove': talk(nela(
      'Hier stehen die kranken Bäume dicht an dicht. Sogar das Moos ist blass geworden.',
      'Manche der Schwestern hier platzen vor Sporen. Lähmen, dann Abstand.',
    )),
    'intro:rain': talk(nela('Regen und Böen. Keine vernünftige Biene fliegt bei so einem Wetter.', 'Gut, dass heute niemand Vernunft verlangt.')),
    'intro:returning': talk(nela('Das ist er. Der erste Baum. Von hier kam alles.', 'Und vor ihm … die Königin.')),

    'intro:oldOaks': talk(
      juna('Die Eichen sind ja älter als meine Ausreden.'),
      nela('Hirschkäfer. Vorn sind sie aus Eisen. Ich komme lieber von hinten.'),
    ),
    'intro:mushroomDell': talk(
      juna('Ein Hexenring! Man darf sich etwas wünschen.'),
      nela('Was hast du dir gewünscht?'),
      juna('Dass wir den Eingang finden.'),
    ),
    'intro:fallenGiant': talk(
      nela('Der Stamm liegt quer durch den ganzen Wald. Es gibt nur zwei Lücken.'),
      juna('Dann wissen die anderen auch, wo wir herauskommen.'),
    ),
    'intro:stagThrone': talk(
      nela('Eine Burg aus Wurzeln. Und mittendrin schläft ein Geweih.'),
      juna('An dem Geweih hängt noch jemand dran, Nela.'),
    ),
    'intro:pebbleBank': talk(
      juna('Kiesel, Sonne, Wasser. Sollen wir nicht einfach Urlaub machen?'),
      nela('Die da auf dem Wasser laufen, haben auch keinen.'),
    ),
    'intro:reedMaze': talk(
      nela('Mitten durch das Schilf geht es langsam. Außen herum geht es schneller.'),
      juna('Das sagst du jetzt. Gleich sagst du: Juna, wo sind wir?'),
    ),
    'intro:rapids': talk(
      nela('Die Strömung schiebt. Gegen sie anzufliegen lohnt sich nicht.'),
      juna('Endlich ein Fluss, der weiß, was er will.'),
    ),
    'intro:lilyCourt': talk(
      juna('Schau, wie schön die Seerosen blühen.'),
      nela('Und in der Mitte schläft die größte Libelle, die ich je gesehen habe.'),
      juna('Sag nicht „größte“, solange wir leise sein müssen.'),
    ),
    'intro:needleFloor': talk(
      nela('Alles voller Nadeln. Man hört keinen Schritt.'),
      juna('Wir haben Flügel, Nela.'),
      nela('Die Borkenkäfer nicht. Wackelt der Boden, dann weg da.'),
    ),
    'intro:resinSlope': talk(
      nela('Drei Stufen hinauf. Und überall Harz.'),
      juna('Ich fasse nichts an. Ich bin schließlich lernfähig.'),
    ),
    'intro:barkMines': talk(
      juna('Klopf, klopf.'),
      nela('Wer ist da?'),
      juna('Das war nicht ich.'),
    ),
    'intro:waspCastle': talk(
      nela('Die Papierburg. Zwei Tore, viele Stacheln, eine Königin.'),
      juna('Ich hätte gern ein drittes Tor. Zum Hinausfliegen.'),
    ),
    'intro:cottonField': talk(
      juna('Weiße Watte, so weit man sieht. Hier könnte man wunderbar schlafen.'),
      nela('Hier sirrt es. Die Mücken wollen kein Blut, sie wollen meinen Pollen.'),
    ),
    'intro:sunkenPath': talk(
      nela('Bleib über den Bohlen. Der Schlamm hält alles fest.'),
      juna('Auch mein Halstuch?'),
      nela('Vor allem dein Halstuch.'),
    ),
    'intro:foggyPools': talk(
      nela('Ich sehe kaum meine eigenen Fühler.'),
      juna('Ich sehe einen von meinen. Der andere zeigt nach hinten.'),
    ),
    'intro:moonPond': talk(
      juna('Der Mond ist ins Wasser gefallen.'),
      nela('Daneben schläft eine Motte. Wenn sie blitzt, will ich nicht in ihrer Nähe sein.'),
    ),
  };

  // Beauftragte aus anderen Völkern. Die ersten vier schenken eine Verbesserung, die anderen drei Punkte.
  const envoys = {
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
      tau('Ich bin Tau. Ich habe im Regen geübt, weil sonst keiner da war, um mir abzusagen.'),
      tau('Der erste kranke Baum steht gleich da vorn. Heilt er, atmen alle anderen auf.', 'Vor ihm sitzt eine Königin. Ich wollte sie ansprechen. Dann wollte ich nicht mehr.'),
      tau('Schüttel die Flügel so, siehst du? Schneller fliegen, schneller ausweichen.'),
    ),
    eichel: talk(
      eichel('Halt! Wer da? Ach. Bienen. Gesunde sogar. Eichel mein Name, letzter Wachkäfer im Dienst.'),
      eichel('Unsere Leute haben am süßen Harz geleckt. Jetzt rammen sie alles, was summt.', 'Von vorn prallst du am Panzer ab. Lass sie rammen, dann stich von hinten. Und klappt ein Marienkäfer zu, warte, bis er wieder aufmacht.'),
      eichel('Ich zeige euch, wie Käfer trainieren. Drei Übungen. Die vierte habe ich vergessen.'),
    ),
    welle: talk(
      welle('Ich bin Welle. Entschuldigt, ich kann nicht stillstehen, sonst gehe ich unter.'),
      welle('Das Harz ist den Fluss heruntergetrieben. Alle haben davon gekostet. Ich war gerade woanders. Ich bin immer gerade woanders.'),
      welle('Libellen fliegen nur geradeaus. Geh aus der Linie, dann sind sie müde. Und wo ein Kreis auf dem Boden erscheint, landet gleich ein Wasserläufer.', 'Hier, drei Schritte, die ich beim Laufen gelernt habe. Schnell, bevor ich weiter muss.'),
    ),
    zimt: talk(
      zimt('Bitte nicht schreien. Ja, ich bin eine Wespe. Nein, ich will nichts von eurem Kuchen.'),
      juna('Wir haben Kuchen?'),
      zimt('Mein Volk baut aus Holz. Das Holz war krank, und jetzt ist es mein Volk auch.', 'Wir stechen dreimal, das ist Tradition. Nach dem dritten Mal holen wir Luft. Und die Borkenkäfer kommen von unten.'),
      zimt('Ich zeige euch drei Handgriffe. Dafür erzählt ihr herum, dass ich höflich war.'),
    ),
    funke: talk(
      funke('Pst! Nicht so hell! Ach nein. Das bin ja ich.'),
      funke('Ich bin Funke. Ein Glühwürmchen, das sich im Dunkeln fürchtet. Lacht ruhig, das tun alle.'),
      nela('Wir lachen nicht.'),
      funke('Die anderen gehen aus und woanders wieder an. Sucht das Flimmern, nicht das Licht. Und lasst die Mücken nicht an euren Pollen.', 'Drei Kniffe kann ich euch zeigen. Bei Licht. Bitte bei Licht.'),
    ),
  };

  const junaTalks = {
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
  };

  // Gespräche nach dem Level. Nach einem Endgegner hat er selbst schon gesprochen.
  const friendship = {
    'friend:edge': talk(
      juna('Wir haben gewonnen! Hast du gesehen, wie ich … na ja, wie du … also wir!'),
      nela('Ich habe es gesehen. Danke, Juna.'),
      juna('Bedankt hat sich bei mir schon lange niemand mehr. Mach das ruhig öfter.'),
    ),
    'friend:forest': talk(
      juna('Mein Volk sagt, ich rede zu viel.'),
      nela('Stimmt.'),
      juna('He!'),
      nela('Hör nicht auf. In meinem Nest war es so still.'),
    ),
    'friend:brook': talk(
      nela('Warum hat dich die Krankheit verschont?'),
      juna('Ich sollte Harz holen. Ich habe stattdessen ein Nickerchen gemacht.', 'Als ich aufwachte, war alles anders. Seitdem schlafe ich schlecht.'),
      nela('Heute Nacht halte ich Wache.'),
    ),
    'friend:sickgrove': talk(
      juna('Als du vorhin fast … also, ich hatte kurz Angst. Nur kurz.'),
      nela('Du hast geschrien.'),
      juna('Taktisches Summen. Pass trotzdem auf dich auf, ja? Ich habe nur eine von dir.'),
    ),
    'friend:rain': talk(
      juna('Wenn das alles vorbei ist … wo fliegst du dann hin?'),
      nela('Nach Hause. Falls ich es wiederfinde, so weit, wie wir geflogen sind. Kommst du mit?'),
      juna('Gibt es da Frühstück?'),
      nela('Es wird welches geben.'),
    ),
    'friend:returning': talk(
      juna('Sie hat gesprochen! Aus der Sonnenblume! Hätte ich einen Knicks machen sollen?'),
      nela('Du hast einen gemacht. Du bist über einen Stein gestolpert.'),
      juna('Zählt. So. Und jetzt schauen wir uns an, wo wir eigentlich sind.'),
    ),

    'friend:mushroomDell': talk(
      juna('Einmal habe ich auf einem Pilz übernachtet. Danach hatte ich einen Hut.'),
      nela('Und jetzt?'),
      juna('Jetzt habe ich dich. Ein Hut wäre bei Regen besser. Sonst nicht.'),
    ),
    'friend:fallenGiant': talk(
      nela('Aus dem alten Stamm wachsen schon wieder kleine Eichen.'),
      juna('Weil du ihn bestäubt hast.'),
      nela('Weil er sich hingelegt hat, damit Licht hereinkommt.'),
      juna('Das ist schön. Ich sage dann mal nichts. Kurz.'),
    ),
    'friend:stagThrone': talk(
      juna('Er hat sich verbeugt. Vor uns! Mit dem ganzen Geweih!'),
      nela('Du bist hinter mich gesprungen.'),
      juna('Um dir den Vortritt zu lassen. Hofetikette.'),
    ),
    'friend:reedMaze': talk(
      juna('Juna, wo sind wir?'),
      nela('Das war mein Satz.'),
      juna('Ich wollte ihn dir abnehmen. Freundinnen teilen.'),
    ),
    'friend:rapids': talk(
      nela('Du bist mir hinterhergesprungen, als mich die Strömung hatte.'),
      juna('Ich bin ausgerutscht.'),
      nela('Mit Anlauf?'),
      juna('Sehr stark ausgerutscht.'),
    ),
    'friend:lilyCourt': talk(
      juna('Tausend Augen hat sie, und alle haben Danke gesagt.'),
      nela('Eins davon hat dir zugezwinkert.'),
      juna('Welches? … Nein, sag nichts, ich nehme sie alle.'),
    ),
    'friend:resinSlope': talk(
      nela('Du klebst.'),
      juna('Nur links.'),
      nela('Halt still. Das ist gesundes Harz. Riecht nach Wald.'),
      juna('Dann rieche ich ab heute nach Abenteuer.'),
    ),
    'friend:barkMines': talk(
      juna('Es war so dunkel da drin. Hattest du Angst?'),
      nela('Nein. Ich habe dich ja die ganze Zeit gehört.'),
      juna('Siehst du. Zu viel reden rettet Leben.'),
    ),
    'friend:waspCastle': talk(
      juna('Eine Wespe hat sich bei mir entschuldigt. Dreimal hintereinander.'),
      nela('Tradition.'),
      juna('Ich habe dreimal „schon gut“ gesagt. Jetzt bin ich, glaube ich, adoptiert.'),
    ),
    'friend:sunkenPath': talk(
      juna('Mein Halstuch ist braun.'),
      nela('Unter dem Braun ist es blau.'),
      juna('Das gilt für mich auch. Unter dem Lauten bin ich eigentlich ganz … ach, vergiss es.'),
      nela('Vergesse ich nicht.'),
    ),
    'friend:foggyPools': talk(
      nela('Ich habe dich im Nebel verloren. Nur einen Augenblick.'),
      juna('Ich habe dich nicht verloren. Du summst ein kleines bisschen schief. Das finde ich überall.'),
    ),
    'friend:moonPond': talk(
      juna('Ein ganzes Moor voller kleiner Lichter. Als hätte jemand den Himmel fallen lassen.'),
      nela('Sie leuchten für uns.'),
      juna('Dann gehen wir jetzt ganz langsam. Damit sie sich nicht umsonst anstrengen.'),
    ),
  };

  // Der geheilte Endgegner dankt. War er der letzte im ganzen Wald, schickt er Nela danach heim.
  const freed = {
    'freed:clearing': talk(
      queen('… Kleine? Ich hatte einen sehr seltsamen Traum.'),
      nela('Majestät! Ihr seid wieder da. Ich bringe Euch nach Hause. Es ist nur sehr, sehr weit.'),
      queen('Weit? Kind, sieh einmal hinter den Baum.'),
    ),
    'freed:broadleaf': talk(
      stagKing('Hrrm. Wer wagt es, mich als Eiche zu wecken? … Ich war eine Eiche?'),
      nela('Eine sehr stattliche.'),
      stagKing('Das will ich meinen. Mein Volk liegt still, statt zu rammen. Das hat seit hundert Jahren niemand geschafft.', 'Der Laubwald steht in eurer Schuld. Und er steht schon lange, er vergisst nichts.'),
    ),
    'freed:river': talk(
      dragonMother('Ich habe mit allen Augen zugleich geträumt. Jetzt sehe ich nur noch eine kleine Biene.'),
      juna('Zwei!'),
      dragonMother('Zwei kleine Bienen. Verzeiht. Der Fluss läuft wieder klar, meine Kinder schwirren, und keines rast mehr.', 'Was ihr heute getan habt, trägt das Wasser weiter, als ihr fliegen könnt.'),
    ),
    'freed:conifer': talk(
      waspQueen('Ihr seid in meine Burg eingedrungen, habt mein Tor missachtet und mich in eine Distel verwandelt.'),
      nela('Ja. Entschuldigung.'),
      waspQueen('Danke. Danke. Danke.'),
      juna('Tradition.'),
      waspQueen('Man hält uns für Feinde der Bienen. Morgen lasse ich etwas anderes an das Tor schreiben.'),
    ),
    'freed:moor': talk(
      moonMoth('Leise. Der Nebel hebt sich gerade, das ist der schönste Teil.'),
      nela('Seid Ihr gesund?'),
      moonMoth('Ich bin wach. Das ist im Moor schon viel. Meine Lichter führen niemanden mehr in die Irre.', 'Ihr habt im Dunkeln nicht aufgehört, füreinander zu summen. Daran habe ich euch erkannt.'),
    ),
    'sendHome:broadleaf': talk(
      stagKing('Und nun hört ihr einem alten König zu. Die Wurzeln erzählen, dass der ganze Wald wieder gesund ist. Kein krankes Harz mehr, nirgends.'),
      nela('Nirgends? Dann sind wir … fertig?'),
      stagKing('Fertig ist man nie. Aber daheim wird man erwartet. Fliegt zurück zu eurem Nest. Mein Volk ist schon vorausgekrabbelt.'),
      juna('Vorausgekrabbelt? Wie lange waren wir denn hier drin?'),
    ),
    'sendHome:river': talk(
      dragonMother('Ich sehe bis zur Quelle und bis zum Meer. Nirgends ist mehr ein kranker Baum. Ihr wart bei allen.'),
      nela('Bei allen. Und was tun wir jetzt?'),
      dragonMother('Jetzt fliegt ihr heim. An eurem Nest glitzert es von Flügeln, und keiner will ohne euch anfangen.'),
      juna('Anfangen womit? Mit dem Frühstück?'),
    ),
    'sendHome:conifer': talk(
      waspQueen('Meine Späherinnen melden: Der Wald ist geheilt. Vollständig. Sie haben dreimal nachgesehen.'),
      nela('Dann braucht uns hier niemand mehr.'),
      waspQueen('Hier nicht. Bei euch daheim schon. Alle, denen ihr geholfen habt, sind unterwegs zu eurem Nest. Abflug. Das ist ein Befehl und eine Einladung.'),
      juna('Gibt es Kuchen?'),
      waspQueen('Zimt sagte, ihr bringt den mit.'),
    ),
    'sendHome:moor': talk(
      moonMoth('Seht ihr die Lichter hinter den Bäumen? Die gehören nicht mir. Die brennen bei eurem Nest.'),
      nela('Bei uns? Was ist passiert?'),
      moonMoth('Ihr. Ihr seid passiert. Der letzte kranke Baum ist geheilt, und nun warten alle auf euch.', 'Fliegt heim. Heute könnt ihr dem Licht einfach folgen.'),
      juna('Zum ersten Mal höre ich das gern.'),
    ),
  };

  const interlude = {
    homecoming: talk(
      tale('Ein ganzer Kreis, ohne es zu merken. Und das Nest … das Nest ist wieder ganz.'),
      tale('Alle, die als Blumen schliefen, sind erwacht. Wabe für Wabe haben sie ihr Zuhause neu gebaut.'),
      nela('Schau dir das an, Juna.'),
      juna('Ich schaue. Ich suche das Frühstück.'),
    ),
    queenSends: talk(
      queen('Da bist du ja. Ich habe als Sonnenblume hervorragend geschlafen.'),
      queen('Du bist allein losgeflogen und kommst mit einem ganzen Volk zurück. Und mit ihr.'),
      juna('Juna, Majestät. Ich habe hauptsächlich Kommentare beigesteuert.'),
      nela('Sie hat viel mehr getan.'),
      queen('Dann bekommt sie die Wabe neben deiner. Nur schlafen könnt ihr darin noch nicht.'),
      queen('Ich habe allen Völkern im Wald geschrieben. Den Käfern, den Libellen, den Wespen, den Lichtern im Moor. Keines hat geantwortet.'),
      nela('Das Harz.'),
      queen('Das Harz. Sie brauchen, was wir hatten: jemanden, der kommt. Fliegt zu ihnen. Wohin zuerst, entscheidet ihr.'),
      queen('Und lasst euch etwas beibringen. Wer geheilt ist, zeigt gern, was er kann.'),
      juna('Also erst die Welt retten, dann Frühstück.'),
      queen('Ich packe euch etwas ein.'),
    ),
    // Jede Rückkehrerin sagt eine dieser Zeilen, im Zwischenakt wie beim Fest.
    resident: talk(lines('Rückkehrerin',
      'Ich war ein Mohn! Mir ist immer noch ganz rot zumute.',
      'Als Farn hat man viel Zeit zum Nachdenken. Ich habe nichts davon genutzt.',
      'Danke, Nela. Wirklich. Ich habe dir die schönste Wabe geputzt.',
      'Hab ich dich gebissen? Entschuldige. Das bin sonst nicht ich.',
      'Wir haben drei Waben mehr gebaut als nötig. Man weiß ja nie, wer zu Besuch kommt.',
      'Ich baue, du ruhst dich aus. Abgemacht?',
    )),
  };

  const festival = {
    festivalArrival: talk(
      tale('Schon von Weitem hört man es. Es summt, sirrt, brummt und klappert.'),
      tale('Im Nest sitzen sie alle: Käfer neben Libellen, Wespen neben Bienen, und über allem die Lichter aus dem Moor.'),
      nela('Sind die alle wegen des Honigs hier?'),
      juna('Nein, du Fliegenpilz. Wegen dir.'),
    ),
    queenFestival: talk(
      queen('Einen ganzen Wald habe ich noch nie zu Gast gehabt. Wir haben nicht genug Becher.'),
      nela('Majestät, wir waren bei allen. Es ist kein kranker Baum mehr da.'),
      queen('Ich weiß. Man riecht es. Zum ersten Mal seit Langem riecht der Wald nur nach Wald.'),
      queen('Aus der einen heilen Wabe ist all das hier geworden. Das warst du, Kleine.'),
      nela('Nicht allein. Juna war dabei. Sie ist meine beste Freundin.'),
      juna('…'),
      queen('Jetzt hast du sie sprachlos gemacht. Das hat der ganze Wald nicht geschafft.'),
      queen('Geht, ihr zwei. Draußen ist Abendlicht. Das Frühstück gibt es morgen, versprochen.'),
    ),
    ending: talk(
      juna('Nela? Du hast das vorhin gesagt. Beste Freundin.'),
      nela('Habe ich.'),
      juna('Gut. Nur damit du es weißt: Du bist auch meine. Schon seit dem zweiten Zombie.'),
      nela('Bleibst du?'),
      juna('Versuch mal, mich loszuwerden.'),
    ),
  };

  // Was die Geretteten beim Fest erzählen, je Art oder Name.
  const guest = (speaker, look, ...texts) => texts.map((text) => ({ speaker, look, text }));
  const healedBee = (type, ...texts) => guest('Rückkehrerin', 'healed:' + type, ...texts);
  const guests = {
    shuffler: healedBee('shuffler', 'Ich bin immer noch langsam. Aber jetzt mit Absicht.', 'Ein Käfer hat mir seinen Stuhl angeboten. Es war ein Pilz.'),
    runner: healedBee('runner', 'Ich war als Erste hier! Ich bin schon dreimal wieder losgeflogen!'),
    nurse: healedBee('nurse', 'Alle schlafen genug, alle essen genug. Du auch? Zeig mal die Zunge.'),
    spitter: healedBee('spitter', 'Ich spucke nur noch Kirschkerne. Ich halte den Waldrekord.'),
    drone: healedBee('drone', 'Ich habe die Tür nicht gesehen. Jetzt haben wir zwei Türen.'),
    splitter: healedBee('splitter', 'Hatschi! Keine Sorge. Das ist nur Heuschnupfen.'),
    stag: guest('Hirschkäfer', 'healed:stag', 'Ich habe beim Tragen geholfen. Und beim Fallenlassen.', 'Mein Rücken ist weich, das weiß jetzt leider jeder. Kraulen ist erlaubt.'),
    ladybug: guest('Marienkäfer', 'healed:ladybug', 'Ich habe mir für heute einen Punkt mehr gemalt. Fällt es auf?'),
    dragonfly: guest('Libelle', 'healed:dragonfly', 'Ich kann jetzt auch Kurven! Schau! … Fast.'),
    strider: guest('Wasserläufer', 'healed:strider', 'Fester Boden ist mir unheimlich. Er gibt überhaupt nicht nach.'),
    wasp: guest('Wespe', 'healed:wasp', 'Guten Abend. Guten Abend. Guten Abend.', 'Ich habe Kuchen mitgebracht. Selbst. Damit das ein für alle Mal geklärt ist.'),
    borer: guest('Borkenkäfer', 'healed:borer', 'Schönes Nest. Kein Holz, aber schön. Ich fasse nichts an.'),
    mosquito: guest('Mücke', 'healed:mosquito', 'Ich trinke nur Nektar. Mit Strohhalm. Er ist eingebaut.'),
    firefly: guest('Glühwürmchen', 'healed:firefly', 'Wir machen heute die Beleuchtung. Sag Bescheid, wenn es romantischer sein soll.'),
    stagKing: guest('Hirschkönig', 'healed:stagKing', 'Ich habe meine Burg abgeschlossen. Dann fiel mir ein, dass sie kein Schloss hat. Nun steht sie eben offen.'),
    dragonMother: guest('Libellenmutter', 'healed:dragonMother', 'Ich sehe von hier aus jeden Gast. Und jeder von ihnen sieht gerade zu dir.'),
    waspQueen: guest('Wespenkönigin', 'healed:waspQueen', 'Am Tor der Papierburg steht jetzt: Bitte klopfen. Es ist ein Anfang.'),
    moonMoth: guest('Mondmotte', 'healed:moonMoth', 'So viele Lampen. Ich habe mich sehr im Griff.'),
    moos: guest('Moos', 'moos', 'Der Stiefel lässt grüßen. Wir haben jetzt auch den zweiten gefunden.'),
    bernstein: guest('Bernstein', 'bernstein', 'Kind! Du bist ja noch dünner geworden! Setz dich. Iss. Dann reden wir.'),
    distel: guest('Distel', 'distel', 'Gut gemacht. … Das war schon die ganze Rede.'),
    tau: guest('Tau', 'tau', 'Es sind alle gekommen. Alle! Ich habe extra gefragt, ob jemand absagen will.'),
    eichel: guest('Eichel', 'eichel', 'Mir ist die vierte Übung wieder eingefallen! Es war Hinsetzen.'),
    welle: guest('Welle', 'welle', 'Ich bleibe den ganzen Abend. Also, ich komme den ganzen Abend immer wieder vorbei.'),
    zimt: guest('Zimt', 'zimt', 'Man hat mir einen Platz neben dem Kuchen gegeben. Freiwillig. Ich bin gerührt.'),
    funke: guest('Funke', 'funke', 'So viele Lichter auf einmal. Ich habe heute überhaupt keine Angst.'),
  };

  const dialogs = {
    ...nest, ...intros, ...envoys, ...junaTalks, ...friendship, ...freed, ...interlude, ...festival,
    guest: { byKey: guests },
  };

  // Techniken lernt Nela von denen, die sie geheilt hat.
  const teach = {
    ramSting: 'Eine geheilte Drohne zeigt Nela, wie man mit Anlauf sticht. Bremsen zeigt sie nicht.',
    honeyShot: 'Eine geheilte Spuckerin zeigt Nela, wie man Honig weit spuckt. Es ist erstaunlich vornehm.',
    bloomBurst: 'Eine geheilte Sporenbiene zeigt Nela, wie man in alle Richtungen zugleich stäubt.',
    beetleShell: 'Ein geheilter Hirschkäfer zeigt Nela, wie man etwas an sich abprallen lässt.',
    dragonGlide: 'Eine geheilte Libelle zeigt Nela, wie man über Wasser und Schlamm einfach hinwegsaust.',
    tripleSting: 'Eine geheilte Wespe zeigt Nela den Dreifachstich. Tradition verpflichtet.',
    glowFlash: 'Ein geheiltes Glühwürmchen zeigt Nela, wie man leuchtet, bis alle anderen Sternchen sehen.',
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
    boss: ['Da wacht jemand auf. Jemand Großes.', 'Ich nehme die linke Hälfte, du die gefährliche.', 'Zusammen, Nela. Wie immer.'],
    rescue: ['Hab dich! Heute fällt hier keine um.', 'Aufstehen, Nela. Wir sind noch nicht fertig.', 'Nichts da. Ich habe nur eine von dir.'],
  };

  // Figur hinter jedem Sprechernamen; die Erzählerin hat kein Porträt. Eine Zeile mit eigenem look geht vor.
  const portraits = {
    Nela: 'nela', Juna: 'juna', Moos: 'moos', Bernstein: 'bernstein', Distel: 'distel', Tau: 'tau',
    Eichel: 'eichel', Welle: 'welle', Zimt: 'zimt', Funke: 'funke',
    'Königin': 'queen', Duftbrief: 'queen', 'Rückkehrerin': 'resident2', 'Erzählerin': null,
    'Hirschkönig': 'healed:stagKing', Libellenmutter: 'healed:dragonMother', 'Wespenkönigin': 'healed:waspQueen', Mondmotte: 'healed:moonMoth',
    'Hirschkäfer': 'healed:stag', 'Marienkäfer': 'healed:ladybug', Libelle: 'healed:dragonfly', 'Wasserläufer': 'healed:strider',
    Wespe: 'healed:wasp', 'Borkenkäfer': 'healed:borer', 'Mücke': 'healed:mosquito', 'Glühwürmchen': 'healed:firefly',
  };

  const upgrades = {
    bigPollen: 'Großer Pollenbeutel: mehr Vorrat, größere Wolke',
    extraHeart: 'Bernsteins Honig: ein Herz mehr',
    longSting: 'Geschärfter Stachel: mehr Reichweite und Wirkung',
    swiftWings: 'Flinke Flügel: schneller fliegen, öfter ausweichen',
  };

  BG.story = { dialogs, barks, portraits, upgrades, teach };
})();
