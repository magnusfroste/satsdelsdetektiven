# Satsdelsdetektiven

Satslära för åk 7–9 (svenska och svenska som andraspråk) – inför läxförhöret om satsdelar. Ren HTML, CSS och
JavaScript utan byggsteg, byggd på Skolappars startmall "stationer" (`core.js` är motorn). `data.js` har
meningarna, `grammar.js` läser dem, `app.js` är uppgiftsmotorn och modellerna och `tasks.js` uppgifterna och
stationerna.

## Upplägg
Över 110 meningar är skrivna och analyserade för hand (subjekt, predikat, objekt, predikatsfyllnad, adverbial,
attribut och bisatser). Alla uppgifter, frågetest, omflyttningar och förklaringar räknas fram ur samma analys, så
svaret och förklaringen säger alltid samma sak. Tvetydiga meningar är borttagna.

Varje station börjar med en **mening att undersöka**: eleven markerar satsdelar ord för ord med färgpennor,
trycker Kolla, öppnar frågetesten och flyttar en del först för att se att det böjda verbet står kvar på plats 2
(V2-regeln). Sedan en fråga där eleven gissar först, och sex uppgifter som klättrar från **Nivå 1 (åk 7)** via
Nivå 2 (åk 8) och Nivå 3 (åk 9) till **Kluring**. Rätt på första försöket ger en nivå upp, ett visat svar en nivå
ned. Ledtrådar finns i tre steg, fel svar får en förklaring av just det misstaget (till exempel "det är ett
adverbial – det svarar på Var …?"), missade uppgifter kommer tillbaka som repetition, en omgång utan ledtrådar
ger en extra stjärna och fyra rätt i rad gör stationen klar. Varje station slutar med "Det här kan du nu".

Sätten att svara: välja alternativ, trycka på ord i meningen, ge varje del en satsdel (hela analysen) och bygga
om meningen i en ny ordning.

## Stationer
1. **Subjekt och predikat** – frågetestet (Vem eller vad + predikatet?), predikat med flera verb, byt tid för att
   hitta verbet, subjektet efter verbet (omvänd ordföljd) och V2-regeln: plats 2 räknas i satsdelar.
2. **Objekten** – direkt och indirekt objekt med frågetesten, objekt eller adverbial, IO före DO, ta bort IO
   eller DO i modellen, och objektsform (dem, honom, oss).
3. **Predikatsfyllnad** – efter är, blev, heter, verkar; predikatsfyllnad, objekt eller adverbial ("hemma"
   efter "är" är ett adverbial), kongruens (huset är stort, husen är stora) och "Det gamla huset var stort".
   Fliken Kongruens böjer predikatsfyllnaden efter valt subjekt.
4. **Attribut** – huvudord och attribut (adjektiv, genitiv, räkneord, possessivt pronomen, prepositionsattribut,
   relativsats), fram- och efterställda, attribut eller adverbial ("bussen till stan" / "åkte till stan") och
   vilken satsdel attributet hör till. Pilar visar attributen; fliken Bygg frasen lägger till och tar bort attribut.
5. **Huvudsats och bisats** – bisatsinledare, hela bisatsen, inte-testet (BIFF), bisatsens eget subjekt och
   bisatsen som en hel satsdel (adverbial, objekt, subjekt eller attribut). Fliken Bisatsen flyttar bisatsen och
   sätter in inte.
6. **Läxförhöret** – blandad utmaning: åtta uppgifter från alla stationer, i skrivprovets stil.

## Lgr22
- **SV.7-9.1.6** (svenska 7–9) Språkliga strukturer och normer. Stavning, meningsbyggnad, styckeindelning och
  olika typer av textbindning. Ordklasser och satsdelar.
- **SVA.7-9.1.6** (svenska som andraspråk 7–9) Språkliga strukturer och normer. Meningsbyggnad och ordföljd på
  svenska i jämförelse med andra språk eleven kan. Hur orsaks-, konsekvens- och villkorssamband kan formuleras
  genom olika typer av bisatser. Styckeindelning och textbindning med sambandsmarkörer, referensbindning och
  tematisk bindning. Skiljetecken, ordklasser, kongruens, tempus, genus och satsdelar samt stavning.

Samma id:n står i `curriculum.json` och i appens del "För dig som är vuxen".

Terminologin är skolgrammatikens. Artiklarna en, ett, den, det, de räknas inte som attribut, satsadverbial (inte,
alltid) räknas som adverbial, och "till" + mottagare ("gav en bok till mig") tas inte upp eftersom läromedlen
beskriver det olika. Källor: Svenska Akademiens grammatik (1999), Svenska Akademiens språklära (2003) och
Skolverkets kursplaner.

## Integritet
Inget konto, ingen reklam, inga uppgifter om barn. Stjärnor, nivåer och ljudval sparas bara i `localStorage`
(nycklar som börjar med `satsdelsdetektiven:`). Den enda externa filen är Skolappars `kotten.js` (anonyma
räkningar av omgångar). Ingen talsyntes och inga ljudfiler; de korta ljuden görs i webbläsaren och allt står i text.
