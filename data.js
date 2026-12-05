'use strict';
// Satsdelsdetektiven – the sentences and their analysis, written by hand and checked one by one.
//
// One sentence per line, always in straight word order (the subject first, the finite verb second),
// the phrases separated by " | ". A phrase is  [flag]ROLE[*][(question)]:words
//   ROLE  S subjekt · P predikat (one P per verb; the first is the finite verb) · DO direkt objekt ·
//         IO indirekt objekt · PF predikatsfyllnad · A adverbial · SA satsadverbial (inte, aldrig …:
//         an adverbial that sits between the finite verb and the rest)
//   (…)   the question word for the question test: S/DO vem|vad|vilka|vilken, IO till|åt|för (… vem),
//         PF vad|vem|hur|vems, A när|var|vart|hur|hur länge|hur ofta|varför|…
//   ^     DO or PF that may be moved to the front of the sentence (A and S may by default)
//   !     an adverbial that sounds wrong first in the sentence
//   *     the phrase is a bisats; its words are written inleder/subjekt/finit verb/rest
//   P:a~b the verb in another tense ("Byt tid" in the model)
// An entry may be [line, attributes, question overrides]: attributes are [attribute, head word, kind,
// bisats segments] for EVERY attribute in the sentence (articles en/ett/den/det/de are not counted).
// Kinds: poss (possessivt pronomen), adj (adjektiv), gen (genitiv), rakn (räkneord),
// prep (prepositionsattribut), rel (relativsats – en bisats som attribut).
// Left out on purpose: verbs with a fixed preposition (väntar på), particle verbs (tycker om),
// reflexive verbs in the main clause, "till" + receiver, a formal subject (det regnar) and any
// prepositional phrase after a noun that could be read both as attribut and as adverbial.

const PROPER = ['Elin', 'Omar', 'Omars', 'Sara', 'Hugo', 'Nora', 'Leo', 'Ali', 'Wilma', 'Alva', 'Maja', 'Sigge', 'Göteborg', 'Stockholm', 'Norrland'];

const BANK_RAW = [
  // ---- subject and verb, adverbials, two verbs ----
  'S(vem):Min syster | P:sover~sov | A(var):på soffan',
  'S(vad):Bussen | P:kom~kommer | A(när):sent',
  'S(vem):Hela klassen | P:skrattade~skrattar',
  'S(vem):Vi | P:badade~badar | A(var):i sjön | A(hur ofta):varje morgon',
  'S(vem):Morfar | P:fiskar~fiskade | A(var):vid bryggan',
  'S(vem):Jag | P:cyklar~cyklade | A(vart):till skolan',
  'S(vad):Mobilen | P:ringde | A(när):mitt i lektionen',
  'S(vem):Grannens hund | P:skäller~skällde | A(hur länge):hela natten',
  'S(vad):Snön | P:smälte~smälter | A(hur):snabbt',
  'S(vem):Laget | P:vann~vinner | A(hur):med tre mål',
  'S(vem):Min kompis | P:spelar~spelade | DO(vad):fotboll | A(när):på torsdagar',
  'S(vem):Jag | P:har | P:glömt | DO(vad):laddaren | !A(var):hemma',
  'S(vem):Vi | P:ska | P:åka | A(vart):till Göteborg | A(när):på lördag',
  'S(vilka):Mina föräldrar | P:har | SA:aldrig | P:varit | A(var):i Norrland',
  'S(vem):Elin | P:kan | P:simma | A(hur):jättesnabbt',
  'S(vem):Läraren | P:svarade~svarar | SA:inte',
  'S(vad):Lektionen | P:slutar~slutade | A(när):kvart över tre',
  'S(vem):Omar | P:tränar~tränade | A(var):på gymmet | A(hur ofta):tre gånger i veckan',
  'S(vad):Det gamla huset | P:brann | A(när):i natt',
  'S(vem):Katten | P:har | P:sovit | A(var):i min säng | A(hur länge):hela dagen',
  // ---- direct objects ----
  'S(vem):Sara | P:köpte | DO(vad):en ny jacka | A(när):i lördags',
  'S(vem):Vi | P:åt | DO(vad):tacos | A(när):i fredags',
  'S(vem):Hugo | P:har | P:läst | ^DO(vad):hela boken',
  'S(vem):Jag | P:har | SA:redan | P:sett | ^DO(vad):den filmen',
  'S(vem):Mormor | P:bakar~bakade | DO(vad):kanelbullar | A(hur ofta):varje lördag',
  'S(vilka):Grannarna | P:spelade | DO(vad):hög musik | A(hur länge):hela kvällen',
  'S(vem):Nora | P:skriver~skrev | DO(vad):egna låtar',
  'S(vem):Hon | P:berömde | DO(vilka):hela laget | A(när):efter matchen',
  'S(vem):Leo | P:tappade | DO(vad):sin mobil | A(när):i morse',
  'S(vem):Vi | P:ska | P:se | DO(vad):en skräckfilm | A(när):i kväll',
  'S(vilka):Alla i klassen | P:fick | DO(vad):en egen dator',
  'S(vem):Jag | P:träffade | DO(vem):Ali | A(var):på stan',
  'S(vem):Min bror | P:lagar | DO(vad):middag | A(när):på fredagar',
  'S(vem):Hon | P:har | SA:inte | P:gjort | ^DO(vad):läxan',
  'S(vilka):Ni | P:måste | P:läsa | DO(vad):kapitel fyra | A(till när):till i morgon',
  'S(vem):Wilma | P:vann | DO(vad):hela turneringen',
  'S(vem):Jag | P:förstod | SA:inte | DO(vad):frågan',
  'S(vem):Pappa | P:tvättade | DO(vad):bilen | A(när):i söndags',
  'S(vem):Alva | P:spelar | DO(vad):gitarr | A(hur):riktigt bra',
  // ---- indirect objects ----
  'S(vem):Min lillebror | P:gav | IO(till):mormor | DO(vad):en teckning | A(när):i går',
  'S(vem):Elin | P:skickade | IO(till):sin kusin | DO(vad):ett vykort',
  'S(vem):Mamma | P:köpte | IO(åt):mig | DO(vad):en ny cykel',
  'S(vem):Guiden | P:visade | IO(för):oss | DO(vad):vägen',
  'S(vem):Han | P:räckte | IO(till):mig | DO(vad):saltet',
  'S(vem):Läraren | P:gav | IO(till):klassen | DO(vad):en extra vecka',
  'S(vem):Jag | P:ska | P:ge | IO(till):min syster | DO(vad):en tröja | A(när):på födelsedagen',
  'S(vem):Kaféet | P:erbjöd | IO(till):alla gäster | DO(vad):gratis kaffe',
  'S(vem):Kassören | P:gav | IO(till):kunden | DO(vad):kvittot',
  'S(vem):Grannen | P:har | P:sålt | IO(till):oss | DO(vad):sin gamla båt',
  'S(vem):Jag | P:visade | IO(för):Maja | DO(vad):mina bilder',
  // ---- predikatsfyllnad – and "är" + a place, which is an adverbial ----
  'S(vem):Min moster | P:är~var | PF(vad):lärare',
  'S(vad):Vattnet | P:blev | PF(hur):iskallt',
  'S(vem):Vår hund | P:heter | PF(vad):Sigge',
  'S(vad):Filmen | P:verkade | PF(hur):spännande',
  'S(vem):Min kusin | P:har | P:blivit | PF(vad):läkare',
  'S(vem):Jag | P:var | PF(hur):jättetrött | A(när):i morse',
  'S(vilka):Proven | P:var | PF(hur):svåra | A(när):förra veckan',
  'S(vad):Det nya klassrummet | P:är | PF(hur):ljust och fint',
  'S(vem):Min bästa kompis | P:blev | PF(vad):lagkapten',
  'S(vem):Han | P:är | !A(var):hemma | A(när):i dag',
  'S(vem):Vi | P:var | A(var):i Stockholm | A(när):i somras',
  'S(vilka):Alla | P:verkade | PF(hur):nöjda | A(när):efter konserten',
  'S(vilka):Mina kusiner | P:är~var | PF(hur):snälla',
  'S(vad):Tåget | P:var | PF(hur):försenat | A(när):i morse',
  'S(vem):Morfar | P:har | SA:alltid | P:varit | PF(hur):pigg',
  'S(vilka):Mina vänner | P:blev | PF(hur):förvånade',
  // ---- bisatser as adverbial, object and subject ----
  'S(vem):Jag | P:blev | PF(hur):glad | A*(när):när/du/ringde',
  'S(vem):Vi | P:stannar | !A(var):inne | A*(när):när/det/regnar',
  'S(vem):Jag | P:tände | DO(vad):ljusen | A*(när):när/det/blev/mörkt',
  'S(vem):Hon | P:missade | DO(vad):bussen | A*(varför):eftersom/hon/försov/sig',
  'S(vem):Vi | P:spelar | SA:inte | DO(vad):match | A*(på vilket villkor):om/det/snöar',
  'S(vem):Du | P:får | P:låna | DO(vad):min laddare | A*(på vilket villkor):om/du/lämnar/tillbaka den',
  'S(vem):Jag | P:vet | DO*(vad):att/du/har/rätt',
  'S(vem):Hon | P:sa | DO*(vad):att/bussen/var/försenad',
  'S(vem):Jag | P:cyklade | !A(hur):försiktigt | A*(varför):eftersom/det/var/halt',
  'S(vem):Du | P:får | P:komma | A*(på vilket villkor):om/du/vill',
  'S(vem):Jag | P:undrar | DO*(vad):varför/han/skrattar',
  ['S*(vad):Att/vi/vann/matchen | P:var | PF(hur):otroligt', [], { PF: 'Hur var det?' }],
  'S(vem):Hon | P:tränar | A(hur ofta):varje dag | A*(trots vad):trots att/hon/är/trött',
  'S(vem):Vi | P:väntade | A*(hur länge):tills/regnet/slutade',
  'S(vem):Jag | P:gick | !A(vart):hem | A*(när):innan/matchen/var/slut',
  'S(vem):Läraren | P:frågade | DO*(vad):om/vi/hade/läst texten',
  'S(vad):Telefonen | P:ringde | A*(när):medan/vi/åt/middag',
  'S(vem):Han | P:blev | PF(hur):glad | A*(när):när/han/fick/brevet',
  'S(vem):Jag | P:tror | DO*(vad):att/min bror/har/glömt nyckeln',
  'S(vem):Vi | P:missade | DO(vad):början av filmen | A*(varför):eftersom/bussen/var/sen',
  'S(vem):Jag | P:ringer | DO(vem):dig | A*(när):när/jag/är/framme',
  'S(vem):Vi | P:vann | DO(vad):matchen | A*(trots vad):trots att/två spelare/var/sjuka',
  // ---- attribut: every attribute in the sentence is listed ----
  ['S(vad):Min gamla cykel från farfar | P:står | A(var):i garaget', [['Min', 'cykel', 'poss'], ['gamla', 'cykel', 'adj'], ['från farfar', 'cykel', 'prep']]],
  ['S(vad):Skolans nya matsal | P:är | PF(hur):stor', [['Skolans', 'matsal', 'gen'], ['nya', 'matsal', 'adj']]],
  ['S(vilka):Tre elever i klassen | P:har | DO(vad):influensa', [['Tre', 'elever', 'rakn'], ['i klassen', 'elever', 'prep']]],
  ['S(vilken):Den röda jackan | P:är | PF(vems):min', [['röda', 'jackan', 'adj']]],
  ['S(vem):Vi | P:såg | DO(vad):en spännande film | A(när):i går', [['spännande', 'film', 'adj']]],
  ['S(vad):Filmen som vi såg i går | P:var | PF(hur):lång', [['som vi såg i går', 'Filmen', 'rel', 'som/vi/såg/i går']]],
  ['S(vad):Huset vid sjön | P:har | DO(vad):ett rött tak', [['vid sjön', 'Huset', 'prep'], ['rött', 'tak', 'adj']]],
  ['S(vem):Omars lillasyster | P:går | A(var):i ettan', [['Omars', 'lillasyster', 'gen']]],
  ['S(vem):Jag | P:lånade | DO(vad):två tjocka böcker', [['två', 'böcker', 'rakn'], ['tjocka', 'böcker', 'adj']]],
  ['S(vad):Bussen till stan | P:var | PF(hur):försenad', [['till stan', 'Bussen', 'prep']]],
  ['S(vem):Min bror | P:har | DO(vad):en hund som heter Sigge', [['Min', 'bror', 'poss'], ['som heter Sigge', 'hund', 'rel', 'som//heter/Sigge']]],
  ['S(vad):Det kalla vattnet i sjön | P:var | PF(hur):skönt', [['kalla', 'vattnet', 'adj'], ['i sjön', 'vattnet', 'prep']]],
  ['S(vad):Hennes nya mobil | P:var | PF(hur):dyr', [['Hennes', 'mobil', 'poss'], ['nya', 'mobil', 'adj']]],
  ['S(vem):Vi | P:bor | A(var):i ett gult hus', [['gult', 'hus', 'adj']]],
  ['S(vad):Lärarens röst | P:var | PF(hur):hes | A(när):i dag', [['Lärarens', 'röst', 'gen']]],
  ['S(vem):Jag | P:gillar | DO(vad):låtar utan text', [['utan text', 'låtar', 'prep']]],
  ['S(vad):Den första lektionen | P:börjar | !A(när):tidigt', [['första', 'lektionen', 'rakn']]],
  ['S(vad):Ett nytt gym | P:har | P:öppnat | A(var):i vår stad', [['nytt', 'gym', 'adj'], ['vår', 'stad', 'poss']]],
  ['S(vem):Pojken med kepsen | P:spelar | DO(vad):trummor', [['med kepsen', 'Pojken', 'prep']]],
  ['S(vem):Vi | P:åt | DO(vad):pappas goda lasagne', [['pappas', 'lasagne', 'gen'], ['goda', 'lasagne', 'adj']]],
  ['S(vem):Grannens katt | P:sover | A(var):på vår trappa', [['Grannens', 'katt', 'gen'], ['vår', 'trappa', 'poss']]],
  ['S(vad):Den svåra frågan på provet | P:gällde | DO(vad):satsdelar', [['svåra', 'frågan', 'adj'], ['på provet', 'frågan', 'prep']]],
  ['S(vad):Boken som jag läser | P:är | PF(hur):spännande', [['som jag läser', 'Boken', 'rel', 'som/jag/läser']]],
  ['S(vad):Laget som vi mötte i finalen | P:var | PF(hur):starkt', [['som vi mötte i finalen', 'Laget', 'rel', 'som/vi/mötte/i finalen']]],
];

// The noun phrase builder (station Attribut): every form written out by rule from these parts
const NPS = [
  { indef: 'cykel', def: 'cykeln', art: 'den', adj: 'gamla', poss: ['min', 'farfars'], post: 'med tre växlar', rest: 'står i garaget', front: ['I garaget', 'står'] },
  { indef: 'hus', def: 'huset', art: 'det', adj: 'röda', poss: ['vårt', 'mormors'], post: 'vid sjön', rest: 'syns från vägen', front: ['Från vägen', 'syns'] },
  { indef: 'jackor', def: 'jackorna', art: 'de', adj: 'nya', poss: ['mina', 'Saras'], post: 'från rean', rest: 'hänger i hallen', front: ['I hallen', 'hänger'] },
];

// Predikatsfyllnad agrees with the subject: [subject, en | ett | pl, adjectives that make sense]
const KONG_SUBJ = [
  ['Soppan', 'en', ['varm', 'kall', 'god']], ['Vattnet', 'ett', ['varm', 'kall']], ['Bullarna', 'pl', ['varm', 'god', 'stor']],
  ['Huset', 'ett', ['stor', 'gammal', 'ny']], ['Proven', 'pl', ['svår', 'lång']], ['Jackan', 'en', ['ny', 'dyr', 'varm']],
  ['Mina kusiner', 'pl', ['snäll', 'rolig', 'lång']], ['Filmen', 'en', ['lång', 'rolig', 'tråkig']], ['Rummet', 'ett', ['stor', 'kall', 'ny']],
  ['Läxorna', 'pl', ['svår', 'lång', 'rolig']], ['Kaffet', 'ett', ['varm', 'stark', 'god']],
];
const ADJ = { varm: ['varm', 'varmt', 'varma'], kall: ['kall', 'kallt', 'kalla'], god: ['god', 'gott', 'goda'], stor: ['stor', 'stort', 'stora'],
  gammal: ['gammal', 'gammalt', 'gamla'], ny: ['ny', 'nytt', 'nya'], svår: ['svår', 'svårt', 'svåra'], lång: ['lång', 'långt', 'långa'],
  dyr: ['dyr', 'dyrt', 'dyra'], snäll: ['snäll', 'snällt', 'snälla'], rolig: ['rolig', 'roligt', 'roliga'], tråkig: ['tråkig', 'tråkigt', 'tråkiga'],
  stark: ['stark', 'starkt', 'starka'] };
const ADJ_DEF = { varm: 'varma', kall: 'kalla', god: 'goda', stor: 'stora', gammal: 'gamla', ny: 'nya', svår: 'svåra', lång: 'långa', dyr: 'dyra',
  snäll: 'snälla', rolig: 'roliga', tråkig: 'tråkiga', stark: 'starka' };

// Attribute and predikatsfyllnad in one sentence: [the noun, en | ett | pl, the attribute's adjective, the PF's adjective]
// – "Den varma soppan var god." Pairs chosen so the sentence makes sense.
const DEF_PAIRS = [['soppan', 'en', 'varm', 'god'], ['bullarna', 'pl', 'stor', 'god'], ['huset', 'ett', 'gammal', 'stor'], ['proven', 'pl', 'lång', 'svår'],
  ['jackan', 'en', 'ny', 'dyr'], ['filmen', 'en', 'lång', 'tråkig'], ['rummet', 'ett', 'stor', 'kall'], ['läxorna', 'pl', 'lång', 'svår'], ['kaffet', 'ett', 'varm', 'god']];

// PF or direct object: [sentence, the phrase, PF | DO, the other person/thing]
const PF_DO = [
  ['Elin blev läkare.', 'läkare', 'PF'], ['Elin träffade en läkare.', 'en läkare', 'DO'],
  ['Hunden heter Sigge.', 'Sigge', 'PF'], ['Hunden bet brevbäraren.', 'brevbäraren', 'DO'],
  ['Min syster är fotbollsspelare.', 'fotbollsspelare', 'PF'], ['Min syster känner en fotbollsspelare.', 'en fotbollsspelare', 'DO'],
  ['Rummet verkade tomt.', 'tomt', 'PF'], ['Vi städade rummet.', 'rummet', 'DO'],
  ['Omar blev kapten.', 'kapten', 'PF'], ['Laget valde en kapten.', 'en kapten', 'DO'],
  ['Min moster är polis.', 'polis', 'PF'], ['Min moster ringde polisen.', 'polisen', 'DO'],
];

// Attribut or adverbial: [sentence, the prepositional phrase, attr | adv, the word it describes or the question]
const ATTR_ADV = [
  ['Huset vid sjön är gammalt.', 'vid sjön', 'attr', 'huset'], ['Vi badade vid sjön.', 'vid sjön', 'adv', 'Var badade vi?'],
  ['Killen i blå jacka sjunger bra.', 'i blå jacka', 'attr', 'killen'], ['Hon sjunger i kören.', 'i kören', 'adv', 'Var sjunger hon?'],
  ['Bussen till stan var full.', 'till stan', 'attr', 'bussen'], ['Vi åkte till stan.', 'till stan', 'adv', 'Vart åkte vi?'],
  ['Glassen i frysen är slut.', 'i frysen', 'attr', 'glassen'], ['Glassen ligger i frysen.', 'i frysen', 'adv', 'Var ligger glassen?'],
  ['Matchen på lördag är inställd.', 'på lördag', 'attr', 'matchen'], ['Vi spelar på lördag.', 'på lördag', 'adv', 'När spelar vi?'],
  ['Pojken med hunden bor i vårt hus.', 'med hunden', 'attr', 'pojken'], ['Pojken promenerade med hunden.', 'med hunden', 'adv', 'Med vem promenerade pojken?'],
];

// Subject form or object form: [sentence with ___, right, wrong, the role of the gap]
const PRON = [
  ['Jag såg ___ på bussen i går.', 'dem', 'de', 'DO'], ['___ kom för sent till lektionen.', 'De', 'Dem', 'S'],
  ['Mormor gav ___ varsin tröja.', 'dem', 'de', 'IO'], ['Tränaren berömde ___ efter matchen.', 'henne', 'hon', 'DO'],
  ['Vet du om ___ har gjort läxan?', 'de', 'dem', 'S'], ['Kan du skicka ___ bilden?', 'mig', 'jag', 'IO'],
  ['___ och jag ska spela padel.', 'Hon', 'Henne', 'S'], ['Jag ringde ___ i går.', 'honom', 'han', 'DO'],
  ['Läraren visade ___ en film.', 'oss', 'vi', 'IO'], ['___ är snällare än jag trodde.', 'De', 'Dem', 'S'],
  ['Kan ___ hjälpa mig?', 'ni', 'er', 'S'], ['Jag har saknat ___!', 'er', 'ni', 'DO'],
  ['Vi bjöd ___ på fika.', 'dem', 'de', 'DO'], ['I går träffade ___ en kändis.', 'de', 'dem', 'S'],
];

// The bisats builder: a huvudsats and a bisats that can swap places and take "inte"
const BIS_BASE = [
  { hs: ['jag', 'följer', 'med'], bs: ['om', 'du', 'kommer', ''], kind: 'villkor', q: 'På vilket villkor?' },
  { hs: ['vi', 'spelar', 'match'], bs: ['om', 'det', 'snöar', ''], kind: 'villkor', q: 'På vilket villkor?' },
  { hs: ['jag', 'kan', 'sova'], bs: ['eftersom', 'grannarna', 'spelar', 'musik'], kind: 'orsak', q: 'Varför?' },
  { hs: ['jag', 'blir', 'orolig'], bs: ['när', 'du', 'svarar', ''], kind: 'tid', q: 'När?' },
];

if (typeof module !== 'undefined') module.exports = { PROPER, BANK_RAW, NPS, KONG_SUBJ, ADJ, ADJ_DEF, DEF_PAIRS, PF_DO, ATTR_ADV, PRON, BIS_BASE };
