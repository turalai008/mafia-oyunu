# MAFIA: Gecənin Sirləri

Aparıcının idarə etdiyi, 4–20 nəfərlik, real vaxtda oynanan sosial deduksiya oyunu. Oyunçular linklə qoşulur, selfi çəkir və kartlarını telefonda görür.

## Başlatmaq

“Mafia oyunu.command” faylına iki dəfə basın: oyun və səhifə açılır. Pəncərəni bağlayanda oyun dayanır. Terminaldan başlatmaq üçün:

```bash
npm install
npm start
```

Terminalda iki ünvan görünəcək: biri bu kompüter, biri eyni Wi-Fi-dakı telefonlar üçün. İnternetdən oynamaq üçün layihəni WebSocket dəstəkləyən istənilən Node.js hostinqinə qoyun (`PORT` mühit dəyişəni oxunur). Otaqlar yaddaşda saxlanır: server yenidən başlasa, gedən oyunlar bağlanır və bir neçə server nüsxəsi otaqları bölüşmür.

## Oyunun gedişi

1. Aparıcı “Aparıcı kimi otaq aç” düyməsini basır, linki WhatsApp ilə göndərir.
2. Oyunçular eyni Wi-Fi-da linki açır, şəkil çəkir və birbaşa açıq otağa girir. Kod yoxdur, link həmişə eynidir (`/?oyuncu`).
3. Aparıcı kart saylarını (mafiya, komissar, kamikadze; istəsə əlavə rollar) və rol şəkillərini seçir. Qalan yerlər vətəndaşlarındır.
4. “Kartları qarışdır” kimə nə düşdüyünü yalnız aparıcıya göstərir, istədiyi qədər yenidən qarışdıra bilər. Sonra kartlar paylanır: 10 saniyəlik səhnədə kart fırlanır, 5-ci saniyədə açılır.
5. Birinci gecə heç kim vurulmur: hamı 60 saniyə ərzində şübhələndiyini seçir, sonra duel olur. Sonra dövrə: gecə → səhər qəzeti → canlı müzakirə → səsvermə → duel → elan.
   - Gecə iki növbədir: əvvəl mafiya bir nəfəri vurur (gizli söhbətdə yazışırlar), sonra komissar vurur. Mafiyadırsa gedir. Kamikadzedirsə, partlayır və birini özü ilə aparır. Başqa şəhər tərəfindəndirsə oyunda qalır, komissara “vətəndaşdır” yazılır, qəzet isə ad çəkmədən komissarın səhv vurduğunu, güllənin yan keçdiyini yazır. Vətəndaş və kamikadze gecə heç kimi seçmir. Vurulanın qəzetdəki şəkli gülləbaran olunur.
   - Gecənin saniyəsi yoxdur: aparıcı ekranında yazılanı səslə deyir (“mafiya gözünü açsın”), seçimi görür və təsdiqləyir, sonra komissarın növbəsi gəlir. Aparıcının bağlantısı yoxdursa və ya oyunçu demosunda gecə vaxtla gedir.
   - Müzakirədə vaxt məhdudiyyəti yoxdur. Oyunçu şübhələndiyinin şəklinə toxunur, bu onun səsidir, kimin kimə səs verdiyini hamı görür. “Səsverməyə keç” 60 saniyəni başladır. Aparıcı istənilən vaxt, hətta səhər qəzetindən və kart paylanandan sonra da müzakirəsiz mafiya gecəsinə keçə bilər.
   - Duelə ən çox səs alan, ondan bir səs az alan və bərabər olanların hamısı çıxır. İkinci yer daha geridədirsə, yenə o çıxır.
   - Aparıcının “Vaxtı bitir” düyməsi hər vaxtlı mərhələni dərhal bitirir. “Duelə özüm seçim”, “Oyundan çıxar” və “Gecəyə keç” də var.
6. Dueldə olmayanlar duelistlərdən birinə səs verir. Duelistlər səs vermir. Çox səs alan gedir, ağ-qara şəkli qəzetdə çıxır. Bərabərlikdə aparıcı gecəyə keçir, dueli təkrarlayır və ya birini özü çıxarır. Kamikadze partlayanda 3D bomba 3-2-1 sayır və partlayır; zəif telefonda sadə effekt açılır.

Kamikadze şəhərin tərəfindədir: gecə vurulanda və ya dueldə qovulanda istədiyi bir nəfəri özü ilə aparır. “Özünü partlat” düyməsi ilə bunu istədiyi an özü də edə bilir, oyun sonra qaldığı yerdən davam edir. Hədəfi öz telefonundan seçir, ya da adını deyir və aparıcı şəklinə toxunub təsdiqləyir.

Yüklənən şəkillər yalnız serverin yaddaşında saxlanır və otaq bağlananda silinir. Cihazın öz brauzeri isə son şəkli növbəti oyun üçün yadda saxlayır.

## Bağlantı kəsiləndə

- Zəng gələn və ya telefonu sönən oyunçu oyundan çıxarılmır. Bir neçə saniyədən sonra hamı “Rauf oyunda yoxdur. Geri dönsün, davam edəcəyik” yazısını görür, səsvermə və duel vaxtı dayanır. Qayıdanda oyun özü davam edir. Aparıcı gözləmək istəmirsə, “Onsuz davam et” basır.
- Vətəndaş kimin gülləsinə tuş gəlsə də, uduzma trubası çalınır (`public/audio/lose.m4a`), o vaxt fon musiqisi 70%-dir.
- İştirakçı ekranı bağlayıb açanda musiqi qayıtmır, yalnız effektlər qalır. Səs düyməsini söndürüb yandıranda qayıdır. Aparıcıda musiqi kəsilmir.
- Oyun vaxtı telefonların ekranı sönmür.
- Gec gələn “İzləyici kimi bax” seçir: kartları görmür, səs vermir, yeni oyunda masaya oturur.
- Brauzerini və ya telefonunu dəyişən oyunçu linki yenidən açır, boş yerlərdən öz adına toxunur və aparıcı “Burax” basanda yerinə qayıdır.
- Aparıcı fasilə verib itsə, oyun bir dəqiqədən sonra davam edir.
- Gecə telefonlar toxunuş və mesaj səsi çıxarmır ki, rol bilinməsin.

## Öz səsinizlə elanlar

Oyunun açıldığı kompüterdə otağı açın, “Öz səsinizlə elanlar” bölməsində cümləni yazın və ya hazır səs faylını seçin. Elan mərhələ başlayanda yalnız aparıcının cihazından səslənir. Səslər `voice/` qovluğunda saxlanır.

## İnternetdə (Render)

`render.yaml` hazırdır: Render-də “New → Blueprint” seçib bu layihəni göstərmək kifayətdir. Sayt hər yenilikdən sonra özü yenilənsin deyə GitHub hesabı Render-ə qoşulmalıdır (Account Security → Git Deployment Credentials); qoşulmayıbsa, “Manual Deploy → Deploy latest commit” basılır. Orada hər otağın öz linki olur (`/?r=KOD`), otaqlar qarışmır. Otaqlar yaddaşdadır, amma server yenidən başlasa, gedən oyun itmir: şifrəli surət aparıcının brauzerində durur (`game/save.js`), server onu geri alır, telefonlar özləri qoşulur. Açarı (`SAVE_KEY`) Render özü yaradır, o olmasa, oyun yadda saxlanmır. Demo oyun saxlanmır. Pulsuz variant 15 dəqiqə boş qalanda yatır, ilk açılış təxminən bir dəqiqə çəkir. Kompüterdə eyni rejim: `ONLINE=1 npm start`.

## GitHub

Hər yenilik saxlananda (commit) bu layihəyə özü göndərilir. Oyunçuların şəkilləri və `voice/` qovluğundakı səs yazıları göndərilmir.

## Demo oyun

Ana səhifədə "Demo oyun": aparıcı kimi (7 bot, kartları siz paylayırsınız) və ya oyunçu kimi (6 bot, aparıcını kompüter əvəz edir). Demo otağından çıxanda otaq silinir.

## Giriş səsi və musiqi

Giriş səsi "Qovluğu aç" basılandan 6 saniyə sonra başlayır (`public/app.js`, `VOICE_AT`), girişdə musiqi 80%-dir (`public/audio.js`, `MOOD.intro`), səs gələndə 50%-ə enir (`UNDER_VOICE`) və səsdən sonra qalxır.


İntroda səslənən yazı `public/audio/intro.m4a` faylıdır: əvəz etmək kifayətdir, serveri yenidən başlatmaq lazım deyil. Fon musiqisi orijinaldır, `node studio/music.mjs` onu yenidən yazır. Aparıcı lobbidə beş musiqidən birini seçir; seçim `.music` faylında qalır və girişdə də çalınır.

## Quruluş

- `game/room.js` — bütün qaydalar; `view()` hər oyunçuya yalnız bilməli olduğunu göndərir
- `game/roles.js`, `game/bots.js` — rollar və botlar
- `server.js` — HTTP və WebSocket
- `public/` — interfeys (çərçivəsiz JavaScript); mətnlər `text.js`, səslər `audio.js` faylındadır
- `studio/` — şəkilləri çəkən 3D şeyderlər: `npm run studio`, sonra `http://localhost:3100/?save`

Şəkilləri dəyişmək üçün `public/art/` qovluğunda eyni adlı JPG faylını əvəz edin.

```bash
npm test
```
