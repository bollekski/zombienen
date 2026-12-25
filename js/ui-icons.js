// Zeichen für Knöpfe und Skills als eingebettete SVG-Pfade auf 24×24 Punkten.
(() => {
  const BG = (globalThis.BG ??= {});

  const HEART = 'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20Z';
  const STINGER = 'M12 2 15.5 13 12 22 8.5 13Z';

  const PATHS = {
    // Bedienung
    sting: STINGER + 'M5 6l2 3M19 6l-2 3M4 13h2M18 13h2',
    pollen: 'M7 17a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8M8 21h.01M12 19h.01M16 21h.01M12 14h.01M9 13h.01M15 12h.01',
    dash: 'M13 5l7 7-7 7M6 5l7 7-7 7M2 9h3M2 15h3',
    interact: 'M4 4h16v11h-9l-5 5v-5H4ZM8 8h8M8 11h5',
    pause: 'M8 5v14M16 5v14',

    stingPower: STINGER + 'M5 6l2 3M19 6l-2 3M4 13h2M18 13h2',
    stingReach: 'M3 21 20 4M12 4h8v8M5 13l6 6',
    stingSpeed: 'M16 2l3 10-3 10-3-10ZM3 7h7M2 12h7M3 17h7',
    paralysis: 'M4 5h7l-7 8h7M13 12h7l-7 8h7',
    wingSpeed: 'M3 19C4 9 11 3 21 3c0 9-6 15-18 16ZM8 15c2-4 5-6 9-8',
    dashCooldown: 'M20 12a8 8 0 1 1-2.6-5.9M18 2v5h-5M12 8v4l3 2',
    dashShield: 'M12 2l8 3c0 9-3 13-8 17-5-4-8-8-8-17ZM9 12a3 3 0 1 1 3 3',
    stormWings: 'M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7',
    honeyHeart: HEART,
    pollenBag: 'M8 3h8l-2 4h-4ZM10 7C4 10 3 21 9 21h6c6 0 5-11-1-14M9 14h.01M12 16h.01M15 14h.01M12 12h.01',
    pollenCloud: 'M7 17a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8M8 21h.01M12 19h.01M16 21h.01M12 14h.01',
    waxArmor: 'M12 2l9 5v10l-9 5-9-5V7ZM12 7l4.5 2.5v5L12 17l-4.5-2.5v-5Z',
    junaSting: 'M9 9a5 5 0 1 0 .01 0ZM7 9 5 4M11 9l2-4 3 1M17 13l4 4-4 4M12 17h8',
    junaPollen: 'M12 9a3 3 0 1 0 .01 0ZM12 9V4M12 15v5M9 12H4M15 12h5M10 10 6 6M14 14l4 4M14 10l4-4M10 14l-4 4',
    junaHeart: HEART + 'M12 9v6M9 12h6',
    junaRescue: 'M8 17C4 14 2 12 2 9.5A3 3 0 0 1 8 8a3 3 0 0 1 6 1.5C14 12 12 14 8 17ZM17 11a2.6 2.6 0 0 1 5 1.3c0 2.6-2 4.7-6 7.7-1.5-1-2.6-2-3.5-2.9',
    ramSting: 'M9 5l9 7-9 7ZM2 8h4M2 12h4M2 16h4M21 6v12',
    honeyShot: 'M15 4c4 5 6 8 6 10a6 6 0 0 1-12 0c0-2 2-5 6-10ZM2 10h5M3 15h3',
    bloomBurst: 'M12 9a3 3 0 1 0 .01 0ZM12 2.500a2 2 0 1 0 .01 0ZM12 17.500a2 2 0 1 0 .01 0ZM4.5 7a2 2 0 1 0 .01 0ZM19.5 7a2 2 0 1 0 .01 0ZM4.5 14a2 2 0 1 0 .01 0ZM19.5 14a2 2 0 1 0 .01 0Z',
    beetleShell: 'M12 5C5 5 4 21 12 21S19 5 12 5ZM12 5v16M9 5C9 1 15 1 15 5M5 10l-3-2M19 10l3-2M5 16l-3 2M19 16l3 2',
    dragonGlide: 'M12 3v19M12 8C8 3 2 3 2 6s6 4 10 3M12 8c4-5 10-5 10-2s-6 4-10 3M12 12c-4 0-8 3-7 5s5 0 7-3M12 12c4 0 8 3 7 5s-5 0-7-3',
    tripleSting: 'M5 5l2 7-2 7-2-7ZM12 2l2.5 10L12 22 9.5 12ZM19 5l2 7-2 7-2-7Z',
    glowFlash: 'M12 8a4 4 0 1 0 .01 0ZM12 1.500V4M12 20v2.500M1.5 12H4M20 12h2.500M4.6 4.600l1.8 1.800M17.6 17.600l1.8 1.800M19.4 4.600l-1.8 1.800M6.4 17.600l-1.8 1.8',
  };

  const SVG = 'http://www.w3.org/2000/svg';

  function icon(name) {
    if (!PATHS[name]) throw new Error('ui-icons.js: kein Zeichen für "' + name + '", in PATHS ergänzen');
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', PATHS[name]);
    svg.append(path);
    return svg;
  }

  Object.assign(BG.ui, { icon });
})();
