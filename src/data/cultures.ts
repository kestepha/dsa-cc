import type { Culture } from '../types/character';

// apCost = Kulturpaket-AP laut Regel-Wiki (Details und Links in cultureDetails.ts)
// Früher eigene Platzhalter; das Wiki meint mit „Bornland“ und „Nordaventurien“ bei Goblins dieselben Kulturen wie bei Menschen
export const RENAMED_CULTURES: Record<string, string> = { bornlaender_goblin: 'bornlaender', nordaventurier_goblin: 'nordaventurier' };

export const CULTURES: Culture[] = [
  // Menschenkulturen - Mittelländer
  { id: 'andergaster', name: 'Andergaster', speciesIds: ['mensch', 'halself'], apCost: 20, description: 'Bewohner des Königreichs Andergast, geprägt von Steineichenwäldern und dem Streit mit Nostria.' },
  { id: 'bornlaender', name: 'Bornländer', speciesIds: ['mensch', 'halself', 'goblin'], apCost: 18, description: 'Vom leibeigenen Bauern der Bronnjaren bis zum Kaufmann im weltoffenen Festum.' },
  { id: 'engasaler', name: 'Engasaler', speciesIds: ['mensch'], apCost: 10, description: 'Bewohner eines kleinen Herzogtums, über das Andergaster und Nostrier gemeinsam spotten.' },
  { id: 'horasier', name: 'Horasier', speciesIds: ['mensch', 'halself'], apCost: 27, description: 'Kultivierte Bürger des Horasreichs, bekannt für Kunst und Handel.' },
  { id: 'maraskaner', name: 'Maraskaner', speciesIds: ['mensch'], apCost: 26, description: 'Von der Insel Maraskan, viele davon im Exil; sie verehren die Zwillinge Rur und Gror.' },
  { id: 'mittelreicher', name: 'Mittelreicher', speciesIds: ['mensch', 'halself'], apCost: 12, description: 'Die verbreitetste Kultur Aventuriens, vielseitig und anpassungsfähig.' },
  { id: 'nordaventurier', name: 'Nordaventurier', speciesIds: ['mensch', 'halself', 'goblin', 'holberker'], apCost: 25, description: 'Siedler nördlich der Salamandersteine, jenseits der großen Reiche.' },
  { id: 'nostrier', name: 'Nostrier', speciesIds: ['mensch', 'halself'], apCost: 15, description: 'Küstenbewohner Nostrias, die vom Salzarelenfang leben und mit Andergast im Streit liegen.' },
  { id: 'suedaventurier', name: 'Südaventurier', speciesIds: ['mensch'], apCost: 26, description: 'Bewohner der großen Hafenstädte des Südens wie Al’Anfa, die vom Seehandel leben.' },
  { id: 'svellttaler', name: 'Svellttaler', speciesIds: ['mensch', 'halself', 'halbork', 'holberker', 'ork'], apCost: 21, description: 'Händler und Siedler am Svellt, die sich seit dem Orkeinfall mit neuen Herren arrangieren müssen.' },
  { id: 'zyklopaeer', name: 'Zyklopäer', speciesIds: ['mensch'], apCost: 16, description: 'Seefahrer und Händler der Zyklopeninseln.' },

  // Menschenkulturen - weitere
  { id: 'adoru', name: 'Adoru', speciesIds: ['mensch'], apCost: 28, description: 'Bewohner von sechs Städten im unterirdischen Tiefenreich, bekannt für ihre Waffenschmiede.' },
  { id: 'ferkinas', name: 'Ferkinas', speciesIds: ['mensch'], apCost: 39, description: 'Hirten und Krieger der Bergstämme im Raschtulswall und im Khoramgebirge.' },
  { id: 'fjarninger', name: 'Fjarninger', speciesIds: ['mensch'], apCost: 33, description: 'Kleine Jägersippen der Nebelzinnen, kälteerprobt und stolz auf Ehrennamen wie „Bärentöter“.' },
  { id: 'gjalsker', name: 'Gjalsker', speciesIds: ['mensch'], apCost: 34, description: 'Zähe Stammeskrieger und Jäger des Gjalskerlands, kälteresistent und ausdauernd.' },
  { id: 'koboldweltler', name: 'Koboldweltler', speciesIds: ['mensch'], apCost: 18, description: 'In der Koboldwelt aufgewachsene Menschen, oft Schelme mit Freude an Musik und Tanz.' },
  { id: 'norbarden', name: 'Norbarden', speciesIds: ['mensch'], apCost: 18, description: 'Reisende Sippen, die Alaani sprechen, oft Händler, Jäger oder Söldner.' },
  { id: 'nuanaae_lie', name: 'Nuanaä-Lie', speciesIds: ['mensch'], apCost: 40, description: 'Stammeskultur der Nujuka sprechenden Jäger und Fallensteller.' },
  { id: 'trollzacker', name: 'Trollzacker', speciesIds: ['mensch'], apCost: 38, description: 'Raue Bergstämme der Trollzacken, die Beinamen erst verdienen müssen.' },
  { id: 'zahori', name: 'Zahori', speciesIds: ['mensch'], apCost: 28, description: 'Fahrendes Volk der Gaukler, Händler und Streuner, das Tulamidya spricht.' },

  // Menschenkulturen - Nivesen
  { id: 'nivesen', name: 'Nivesen', speciesIds: ['mensch', 'halself'], apCost: 37, description: 'Nomadische Sippen des Nordens, die mit ihren Karenherden ziehen.' },

  // Menschenkulturen - Thorwaler
  { id: 'thorwaler', name: 'Thorwaler', speciesIds: ['mensch', 'halself', 'halbork', 'ork'], apCost: 24, description: 'Furchtlose Seefahrer und Krieger des Nordens.' },

  // Menschenkulturen - Tulamiden
  { id: 'aranier', name: 'Aranier', speciesIds: ['mensch'], apCost: 26, description: 'Bewohner Araniens, wo vor allem Frauen über Handel und Politik bestimmen.' },
  { id: 'mhanadistani', name: 'Mhanadistani', speciesIds: ['mensch'], apCost: 28, description: 'Tulamiden aus den alten Städten zwischen Mhanadi und Gadang, etwa Fasar.' },
  { id: 'novadis', name: 'Novadis', speciesIds: ['mensch'], apCost: 25, description: 'Bewohner der Wüste Khôm, die nach den 99 Gesetzen Rastullahs leben.' },

  // Menschenkulturen - Waldmenschen
  { id: 'waldmenschen', name: 'Waldmenschen', speciesIds: ['mensch'], apCost: 42, description: 'Urbewohner des Dschungels, eins mit der Natur.' },
  { id: 'utulus', name: 'Utulus', speciesIds: ['mensch'], apCost: 40, description: 'Bewohner der Waldinseln, erfahren mit Kanu und Fischfang.' },
  { id: 'tocamuyac', name: 'Tocamuyac', speciesIds: ['mensch'], apCost: 49, description: 'Floßleute der Tahaya, die zwischen Uthuria und den Küsten Aventuriens Handel treiben.' },

  // Elfenkulturen
  { id: 'auelfen', name: 'Auelfen', speciesIds: ['elf', 'halself'], apCost: 43, description: 'Elfen der Flüsse und Auen, freundlich und offen.' },
  { id: 'firnelfen', name: 'Firnelfen', speciesIds: ['elf', 'halself'], apCost: 55, description: 'Elfen des ewigen Eises, verschlossen und geheimnisvoll.' },
  { id: 'waldelfen', name: 'Waldelfen', speciesIds: ['elf', 'halself'], apCost: 47, description: 'Elfen der tiefen Wälder, Hüter der Bäume.' },
  { id: 'steppenelfen', name: 'Steppenelfen', speciesIds: ['elf', 'halself'], apCost: 48, description: 'Elfen der Steppe, begabte Reiter und Bogenschützen.' },
  { id: 'wuestenelfen', name: 'Wüstenelfen', speciesIds: ['elf', 'halself'], apCost: 55, description: 'Elfen der Wüste, geübt mit Bogen und Wurfwaffen.' },

  // Zwergenkulturen
  { id: 'ambosszwerge', name: 'Ambosszwerge', speciesIds: ['zwerg'], apCost: 31, description: 'Bergzwerge, meisterhafte Schmiede und Bergleute.' },
  { id: 'brillantzwerge', name: 'Brillantzwerge', speciesIds: ['zwerg'], apCost: 29, description: 'Edelsteinzwerge, berühmt für ihre Juwelierkunst.' },
  { id: 'erzzwerge', name: 'Erzzwerge', speciesIds: ['zwerg'], apCost: 34, description: 'Hüter der Überlieferungen und alten Handwerkskunst ihrer Vorfahren in Xorlosch.' },
  { id: 'huegelzwerge', name: 'Hügelzwerge', speciesIds: ['zwerg'], apCost: 13, description: 'Freundliche Zwerge der Hügel, geschickte Handwerker.' },
  { id: 'wildzwerge', name: 'Wildzwerge', speciesIds: ['zwerg'], apCost: 17, description: 'Auch Brobim genannt: Zwerge des hohen Nordens, die den Verwandten im Süden misstrauen.' },

  // Ork/Goblin/Holberker Kulturen
  { id: 'orkland', name: 'Orkland', speciesIds: ['ork', 'halbork'], apCost: 40, description: 'Stammeskultur der Orks, geprägt von Stärke und Tradition.' },
  { id: 'raeuberbande', name: 'Räuberbande', speciesIds: ['halbork', 'ork', 'goblin', 'mensch'], apCost: 34, description: 'Gesetzloses Leben abseits der Zivilisation.' },
  { id: 'holberk', name: 'Holberk', speciesIds: ['holberker'], apCost: 27, description: 'Die Kultur der Stadt Ohort, in zwei Kasten geteilt: Kraniche und Ratten.' },
  { id: 'stammesgoblins', name: 'Stammesgoblins', speciesIds: ['goblin'], apCost: 45, description: 'Freie Goblinstämme in Bornland und Wildnis, beraten vom Rat der Frauen.' },

  // Achaz Kulturen
  { id: 'achaz_rha', name: 'Achaz-Rha', speciesIds: ['achaz'], apCost: 55, description: 'Achaz der alten Städte in den Echsensümpfen, deren Priester das Wissen der Echsenreiche hüten.' },
  { id: 'ctki_ssrr', name: "Ctki'Ssrr", speciesIds: ['achaz'], apCost: 49, description: 'Achaz der Echsensümpfe, die sich wieder den alten Traditionen zuwenden.' },
  { id: 'stammesachaz', name: 'Stammesachaz', speciesIds: ['achaz'], apCost: 50, description: 'Achaz-Sippen der Sümpfe und Regenwälder, denen der Zusammenhalt über alles geht.' },

  // Nachtalb Kultur
  { id: 'nai_ashyrr', name: 'Nai Ashyrr', speciesIds: ['nachtalb'], apCost: 55, description: 'Nachtalben, die ihre Meeresstädte verlassen haben und auf Eisseglern den Norden durchqueren.' },
];
