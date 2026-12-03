# Corpus selection and balancing

Source: the supplied `proverbs.txt`, preserved unchanged. SHA-256: `e96b84c64867274548e94ca3f1281637e5da98269794acd71274b6c1be1de206`.

- 535 original lines; 446 eligible phrases, 20–50 characters.
- 348 evaluation phrases in 174 matched pairs ([64, 53, 57] pairs across the three length strata).
- 24 separate practice phrases; 74 separate model-training phrases. These three pools are disjoint.
- Length strata follow the eligible pool's empirical tertiles: 20–28, 29–35, 36–50 characters. Each participant receives one evaluation pair per stratum.
- Pairs differ by at most 2 characters and 1 word. Matching additionally considers character distribution, QWERTY row transitions and repeated letters.
- Evaluation-pool character total-variation distance from the eligible supplied corpus is 0.0092 (0 means identical). This describes this corpus, **not Portuguese language in general**.

The source is already lowercase, unaccented Portuguese. Its wording is retained; no accents or punctuation are added. The alphabet includes all a–z keys, but letters absent from the source are naturally absent from test phrases. These are familiar proverbs, not a normed or general-purpose Portuguese sample. Familiarity, uncommon vocabulary and completion from memory may affect performance. No claim of equal empirical difficulty is made; pilot the protocol.

By default, three pairs are sampled at runtime (one per stratum) and assigned to conditions using a counterbalanced A/B flip. Up to eight candidate sets are compared against character and bigram frequencies of the full evaluation pool; the nearest is chosen, subject to measured-block length totals differing by no more than four characters. This reduces chance imbalance while retaining variation. The seed, pair IDs and phrase-level characteristics remain in local session data; the compact summary exports the target and transcription rather than these administrative fields. With the recommended settings, six measured and two practice phrases never repeat within a participant. Other counts are configurable (0–5 practice and 1–12 measured per keyboard); strata counts differ by at most one and no phrases repeat. The block length-gap bound is max(4, ceil(0.8 × measured trials per keyboard)); the word-gap bound is max(2, ceil(measured trials / 2)).

Across participants, the sequential participant number selects one of four allocations: baseline/design order crossed with A/B phrase allocation. Use consecutive numbers per group/design version and keep each four-person block balanced. Random seeds change the sampled phrase pairs; sequences are reproducible from exported data.

The following exclusions are transparent and reproducible. Some lines are outside the chosen task length; others contain joined words, non-proverb intrusions or dated stereotypes. Re-run `python tools/build_corpus.py` after an instructor-level corpus change, then change the protocol/corpus version before collecting new data.

| Source line | Reason | Text |
|---|---|---|
| 3 | outside 20–50 characters | ao rico mil amigos se deparam ao pobre seus irmaos o desamparam |
| 8 | outside 20–50 characters | rei morto rei posto |
| 19 | outside 20–50 characters | sogro e sogra milho e feijao so dao resultado debaixo do chao |
| 34 | outside 20–50 characters | casaras amansaras |
| 40 | outside 20–50 characters | contas sao contas |
| 41 | outside 20–50 characters | gato que nunca comeu azeite quando o come se lambuza |
| 52 | corrupted word join | biscoito de freirafanga de trigo |
| 54 | outside 20–50 characters | quem anda de boca aberta ou entra mosca ou sai asneira |
| 58 | outside 20–50 characters | quem nao age conforme pensa comeca a pensar conforme age |
| 64 | outside 20–50 characters | quem te fala mal de outra pessoa falara mal de ti tambem |
| 67 | ethnic stereotype | um olho no burro e outro no cigano |
| 72 | outside 20–50 characters | o seu a seu dono |
| 78 | outside 20–50 characters | querer e poder |
| 85 | corrupted word join | passarinhos e pardaisnao sao todos iguais |
| 96 | outside 20–50 characters | nao facas aos outros o que nao gostas que te facam a ti |
| 101 | outside 20–50 characters | se mal jantas e pior ceias minguantes as carnes e crescentes as veias |
| 102 | outside 20–50 characters | o que arde cura |
| 103 | outside 20–50 characters | gordura e formosura |
| 105 | outside 20–50 characters | quem ovos vende e galinhas nao tem de algum lado eles vem |
| 108 | disability stereotype | mais depressa se apanha um mentiroso que um coxo |
| 109 | outside 20–50 characters | o calado e o melhor |
| 116 | outside 20–50 characters | quem parte e reparte e nao fica com a maior parte ou e tolo ou nao tem arte |
| 130 | outside 20–50 characters | o trabalho da saude |
| 133 | outside 20–50 characters | trabalho de menino e pouco quem nao o aproveita e louco |
| 142 | outside 20–50 characters | alma ate almeida |
| 143 | outside 20–50 characters | antes a minha face com fome amarela que vergonha nela |
| 150 | outside 20–50 characters | quem acha guarda |
| 163 | outside 20–50 characters | se nao chover pelo sao mateus guarda as ovelhas que os borregos nao sao teus |
| 180 | corrupted word join | vaose os aneis ficam os dedos |
| 183 | outside 20–50 characters | a galinha do vizinho e sempre mais gorda do que a nossa |
| 184 | outside 20–50 characters | do mal o menos |
| 190 | outside 20–50 characters | penso logo existo |
| 194 | gender stereotype | homem muito perfumado e rima de pe quebrado |
| 195 | corrupted word join | quem anda a chuva molhase |
| 197 | outside 20–50 characters | quem cala consente |
| 198 | outside 20–50 characters | jantar tarde e cear cedo tiram a merenda de permeio |
| 205 | outside 20–50 characters | parar e morrer |
| 206 | outside 20–50 characters | nao ha mal que sempre dure nem bem que se nao acabe |
| 210 | non-proverb intrusion | a minha esposa tem um bom fisico |
| 216 | outside 20–50 characters | se o gato nao come o bife ou o gato nao e gato ou o bife nao e bife |
| 224 | outside 20–50 characters | quem esta no convento e que sabe o que lhe vai dentro |
| 227 | domestic-violence framing | entre marido e mulher nunca metas a colher |
| 245 | gender stereotype | mulher doente mulher para sempre |
| 249 | outside 20–50 characters | vamos por partes |
| 254 | outside 20–50 characters | lenha verde pouco acende e quem muito dorme pouco aprende |
| 258 | outside 20–50 characters | quem cabritos vende e cabras nao tem de algures lhe vem |
| 269 | corrupted word join | olha para ti e ficate por ai |
| 274 | outside 20–50 characters | ai de quem de mim mal diz pior de quem mo chega ao nariz |
| 288 | outside 20–50 characters | diz o roto ao nu |
| 293 | outside 20–50 characters | quem casa quer casa |
| 296 | outside 20–50 characters | a uniao faz a forca |
| 303 | outside 20–50 characters | a laranja de manha e ouro a tarde e prata e a noite mata |
| 311 | outside 20–50 characters | um dia nao sao dias |
| 314 | outside 20–50 characters | por uma besta dar um coice nao se lhe corta uma perna |
| 317 | outside 20–50 characters | quem promete deve |
| 320 | gender stereotype | o vinho faz bem aos homens quando sao as mulheres que o bebem |
| 331 | corrupted word join | a roupa suja lavase em casa |
| 333 | outside 20–50 characters | nao ha sabado sem sol domingo sem missa nem segunda sem preguica |
| 335 | outside 20–50 characters | as palavras sao como as cerejas vem umas atras das outras |
| 343 | family stereotype | pai nao tiveste diabo te fizeste |
| 361 | non-proverb intrusion | nao ao derramamento de sangue |
| 367 | age stereotype | burro velho nao aprende linguas |
| 368 | outside 20–50 characters | em roma se romano |
| 371 | disability stereotype | em terra de cegos quem tem um olho e rei |
| 374 | outside 20–50 characters | quando o mar bate na rocha quem se lixa e o mechilhao |
| 378 | gender stereotype | onde esta galo nao canta galinha |
| 385 | non-proverb intrusion | gosto da humanidade |
| 398 | non-proverb intrusion | o automovel nunca substituira o cavalo |
| 405 | malformed phrase | bem se canta na se mas e quem e |
| 420 | outside 20–50 characters | as tres e de vez |
| 424 | disability stereotype | quem nasce torto tarde ou nunca se endireita |
| 425 | outside 20–50 characters | quem espera por sapatos de defunto toda a vida anda descalco |
| 432 | corrupted word join | o que e nosso vem pararnos a mao |
| 439 | outside 20–50 characters | papagaio teme maleitas porque nao lhe dao amendoas confeitas |
| 444 | outside 20–50 characters | mais vale perder um minuto na vida que a vida num minuto |
| 462 | violence framing | quanto mais me bates mais gosto de ti |
| 484 | demeaning framing | dos fracos nao reza a historia |
| 491 | non-proverb intrusion | nunca pude estudar direito |
| 492 | outside 20–50 characters | a boca do ambicioso so se fecha com terra de sepultura |
| 498 | non-proverb intrusion | es a unica mulher da minha vida |
| 500 | outside 20–50 characters | por mais santo que seja o dia a panela tem que ferver |
| 504 | outside 20–50 characters | a galinha da minha vizinha e sempre melhor que a minha |
| 512 | non-proverb intrusion | so trabalha quem nao sabe fazer mais nada |
| 516 | outside 20–50 characters | para baixo todos os santos ajudam para cima e que as coisas mudam |
| 519 | outside 20–50 characters | em casa onde nao ha pao todos ralham e ninguem tem razao |
| 520 | outside 20–50 characters | cautelas e caldos de galinha nunca fizeram mal a ninguem |
| 529 | outside 20–50 characters | aprender ate morrer |
| 533 | outside 20–50 characters | tempo e dinheiro |
| 535 | non-proverb intrusion | levantarei os caidos e oprimirei os grandes |
