import type { Culture } from '../types/character';

// apCost = Kulturpaket-AP laut Regel-Wiki (Details und Links in cultureDetails.ts)
// Früher eigene Platzhalter; das Wiki meint mit „Bornland“ und „Nordaventurien“ bei Goblins dieselben Kulturen wie bei Menschen
export const RENAMED_CULTURES: Record<string, string> = { bornlaender_goblin: 'bornlaender', nordaventurier_goblin: 'nordaventurier' };

export const CULTURES: Culture[] = [
  // Menschenkulturen - Mittelländer
  { id: 'andergaster', name: 'Andergaster', speciesIds: ['mensch'], apCost: 20, description: 'Kriegerische Kultur aus dem Norden des Mittelreichs.' },
  { id: 'bornlaender', name: 'Bornländer', speciesIds: ['mensch', 'halself', 'goblin'], apCost: 18, description: 'Bewohner des rauen Bornlands an der Grenze zum Norden.' },
  { id: 'horasier', name: 'Horasier', speciesIds: ['mensch', 'halself'], apCost: 27, description: 'Kultivierte Bürger des Horasreichs, bekannt für Kunst und Handel.' },
  { id: 'maraskaner', name: 'Maraskaner', speciesIds: ['mensch'], apCost: 26, description: 'Bewohner der Insel Maraskan, geprägt von Dschungel und Echsen.' },
  { id: 'mittelreicher', name: 'Mittelreicher', speciesIds: ['mensch', 'halself'], apCost: 12, description: 'Die verbreitetste Kultur Aventuriens, vielseitig und anpassungsfähig.' },
  { id: 'nordaventurier', name: 'Nordaventurier', speciesIds: ['mensch', 'halself', 'goblin', 'holberker'], apCost: 25, description: 'Abenteuerlustige Bewohner der Nordmarken.' },
  { id: 'nostrier', name: 'Nostrier', speciesIds: ['mensch', 'halself'], apCost: 15, description: 'Bewohner des greisenreichen Nostria.' },
  { id: 'suedaventurier', name: 'Südaventurier', speciesIds: ['mensch'], apCost: 26, description: 'Sonnengebräunte Bewohner der südlichen Lande.' },
  { id: 'svellttaler', name: 'Svellttaler', speciesIds: ['mensch', 'halself', 'halbork', 'holberker', 'ork'], apCost: 21, description: 'Bewohner des Svellttals, bekannt für ihre Unabhängigkeit.' },
  { id: 'zyklopaeer', name: 'Zyklopäer', speciesIds: ['mensch'], apCost: 16, description: 'Seefahrer und Händler der Zyklopeninseln.' },

  // Menschenkulturen - weitere
  { id: 'adoru', name: 'Adoru', speciesIds: ['mensch'], apCost: 28, description: 'Menschen, die Adorunu sprechen und meist dem Adel oder den freien Ständen angehören.' },
  { id: 'ferkinas', name: 'Ferkinas', speciesIds: ['mensch'], apCost: 39, description: 'Wilde Bergstämme, oft Krieger, Jäger oder Streuner mit viel Wildniserfahrung.' },
  { id: 'fjarninger', name: 'Fjarninger', speciesIds: ['mensch'], apCost: 33, description: 'Stämme des hohen Nordens, kälteerprobt und stolz auf Ehrennamen wie „Bärentöter“.' },
  { id: 'gjalsker', name: 'Gjalsker', speciesIds: ['mensch'], apCost: 34, description: 'Zähe Stammeskrieger und Jäger des Gjalskerlands, kälteresistent und ausdauernd.' },
  { id: 'koboldweltler', name: 'Koboldweltler', speciesIds: ['mensch'], apCost: 18, description: 'In der Koboldwelt aufgewachsene Menschen, oft Schelme mit Freude an Musik und Tanz.' },
  { id: 'norbarden', name: 'Norbarden', speciesIds: ['mensch'], apCost: 18, description: 'Reisende Sippen, die Alaani sprechen, oft Händler, Jäger oder Söldner.' },
  { id: 'nuanaae_lie', name: 'Nuanaä-Lie', speciesIds: ['mensch'], apCost: 40, description: 'Stammeskultur der Nujuka sprechenden Jäger und Fallensteller.' },
  { id: 'trollzacker', name: 'Trollzacker', speciesIds: ['mensch'], apCost: 38, description: 'Raue Bergstämme der Trollzacken, die Beinamen erst verdienen müssen.' },
  { id: 'zahori', name: 'Zahori', speciesIds: ['mensch'], apCost: 27, description: 'Fahrendes Volk der Gaukler, Händler und Streuner, das Tulamidya spricht.' },

  // Menschenkulturen - Nivesen
  { id: 'nivesen', name: 'Nivesen', speciesIds: ['mensch', 'halself'], apCost: 37, description: 'Nomadische Bewohner der ewigen Kälte im Norden.' },

  // Menschenkulturen - Thorwaler
  { id: 'thorwaler', name: 'Thorwaler', speciesIds: ['mensch', 'halself', 'halbork', 'ork'], apCost: 24, description: 'Furchtlose Seefahrer und Krieger des Nordens.' },

  // Menschenkulturen - Tulamiden
  { id: 'aranier', name: 'Aranier', speciesIds: ['mensch'], apCost: 26, description: 'Bewohner des matriarchalischen Aranien, bekannt für Heilkünste.' },
  { id: 'mhanadistani', name: 'Mhanadistani', speciesIds: ['mensch'], apCost: 28, description: 'Gelehrte und Händler aus dem fernen Mhanadistan.' },
  { id: 'novadis', name: 'Novadis', speciesIds: ['mensch'], apCost: 25, description: 'Wüstennomaden mit strengen Traditionen.' },

  // Menschenkulturen - Waldmenschen
  { id: 'waldmenschen', name: 'Waldmenschen', speciesIds: ['mensch'], apCost: 42, description: 'Urbewohner des Dschungels, eins mit der Natur. Dazu zählen auch die Tocamuyac.' },
  { id: 'utulus', name: 'Utulus', speciesIds: ['mensch'], apCost: 40, description: 'Bewohner des südlichen Utulus.' },

  // Elfenkulturen
  { id: 'auelfen', name: 'Auelfen', speciesIds: ['elf', 'halself'], apCost: 43, description: 'Elfen der Flüsse und Auen, freundlich und offen.' },
  { id: 'firnelfen', name: 'Firnelfen', speciesIds: ['elf', 'halself'], apCost: 55, description: 'Elfen des ewigen Eises, verschlossen und geheimnisvoll.' },
  { id: 'waldelfen', name: 'Waldelfen', speciesIds: ['elf', 'halself'], apCost: 47, description: 'Elfen der tiefen Wälder, Hüter der Bäume.' },
  { id: 'steppenelfen', name: 'Steppenelfen', speciesIds: ['elf', 'halself'], apCost: 48, description: 'Elfen der Steppe, begabte Reiter und Bogenschützen.' },
  { id: 'wuestenelfen', name: 'Wüstenelfen', speciesIds: ['elf', 'halself'], apCost: 55, description: 'Elfen der Wüste, geübt mit Bogen und Wurfwaffen.' },

  // Zwergenkulturen
  { id: 'ambosszwerge', name: 'Ambosszwerge', speciesIds: ['zwerg'], apCost: 31, description: 'Bergzwerge, meisterhafte Schmiede und Bergleute.' },
  { id: 'brillantzwerge', name: 'Brillantzwerge', speciesIds: ['zwerg'], apCost: 29, description: 'Edelsteinzwerge, berühmt für ihre Juwelierkunst.' },
  { id: 'erzzwerge', name: 'Erzzwerge', speciesIds: ['zwerg'], apCost: 34, description: 'Die älteste Zwergrasse, Hüter des tiefsten Gesteins.' },
  { id: 'huegelzwerge', name: 'Hügelzwerge', speciesIds: ['zwerg'], apCost: 13, description: 'Freundliche Zwerge der Hügel, geschickte Handwerker.' },
  { id: 'wildzwerge', name: 'Wildzwerge', speciesIds: ['zwerg'], apCost: 17, description: 'Auch Brobim genannt: unfreie Höhlenbewohner, die Rogolan sprechen, oft Jäger, Heiler oder Stammeskrieger.' },

  // Ork/Goblin/Holberker Kulturen
  { id: 'orkland', name: 'Orkland', speciesIds: ['ork', 'halbork'], apCost: 40, description: 'Stammeskultur der Orks, geprägt von Stärke und Tradition.' },
  { id: 'raeuberbande', name: 'Räuberbande', speciesIds: ['halbork', 'ork', 'goblin'], apCost: 34, description: 'Gesetzloses Leben abseits der Zivilisation.' },
  { id: 'holberk', name: 'Holberk', speciesIds: ['holberker'], apCost: 27, description: 'Die Kultur der Holberker, zwischen Menschen und Orks.' },
  { id: 'stammesgoblins', name: 'Stammesgoblins', speciesIds: ['goblin'], apCost: 25, description: 'Stammesleben der Goblins in Höhlen und Wäldern. Das Regel-Wiki nennt noch kein Kulturpaket; 25 AP sind ein Platzhalter.', hidden: true },

  // Achaz Kulturen
  { id: 'achaz_rha', name: 'Achaz-Rha', speciesIds: ['achaz'], apCost: 55, description: 'Die zivilisierteste Achaz-Kultur mit eigener Schrift.' },
  { id: 'ctki_ssrr', name: "Ctki'Ssrr", speciesIds: ['achaz'], apCost: 49, description: 'Kriegerische Achaz-Kultur der Sümpfe.' },
  { id: 'stammesachaz', name: 'Stammesachaz', speciesIds: ['achaz'], apCost: 50, description: 'Traditionelle Stammesachaz der Dschungel.' },

  // Nachtalb Kultur
  { id: 'nai_ashyrr', name: 'Nai Ashyrr', speciesIds: ['nachtalb'], apCost: 55, description: 'Die mysteriöse Kultur der Nachtalben.' },
];
