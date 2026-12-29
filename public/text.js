export const ROLE = {
  don: { name: 'Don', team: 'mafia', line: 'Şəhər sizin adınızı pıçıltı ilə çəkir.', rule: 'Hər gecə mafiya ilə birgə istədiyiniz adamı vurursunuz. Səslər bölünsə, qərar sizindir. Komissarın gülləsi sizi də aparır.', ask: 'Bu gecə kim susmalıdır?' },
  mafia: { name: 'Mafiya', team: 'mafia', line: 'Gündüz dost, gecə qatil.', rule: 'Hər gecə mafiya ilə birgə istədiyiniz adamı vurursunuz. Bir gecədə bir nəfər gedir, ona görə eyni adamı seçin. Gündüz isə günahsız görünməlisiniz.', ask: 'Bu gecə kim susmalıdır?' },
  detective: { name: 'Komissar', team: 'town', line: 'Yalanı səsindən tanıyırsınız.', rule: 'Hər gecə mafiyadan sonra bir nəfəri vurursunuz. Mafiyadırsa, oyunu tərk edir. Kamikadzedirsə, partlayır və bir nəfəri özü ilə aparır. Vətəndaşdırsa, oyunda qalır və qəzet komissarın yanlış vurduğunu yazır, amma ad çəkmir. Kimi vurduğunuzu yalnız siz bilirsiniz.', ask: 'Kimi vurursunuz?' },
  doctor: { name: 'Həkim', team: 'town', line: 'Çantanız həmişə qapının ağzındadır.', rule: 'Hər gecə bir nəfəri ölümdən qoruyursunuz. Eyni adamı ardıcıl iki gecə seçmək olmaz, özünüzü isə cəmi bir dəfə.', ask: 'Kimin yanında olacaqsınız?' },
  singer: { name: 'Müğənni', team: 'town', line: 'Səsiniz hamını yerində saxlayır.', rule: 'Hər gecə bir nəfəri oyalayırsınız: o, həmin gecə heç nə edə bilmir. Eyni adamı ardıcıl iki gecə seçmək olmaz.', ask: 'Kimi oyalayırsınız?' },
  bodyguard: { name: 'Cangüdən', team: 'town', line: 'Güllə əvvəl sizdən keçməlidir.', rule: 'Hər gecə bir nəfəri qoruyursunuz. Ona hücum olsa, yerinə siz ölürsünüz. Eyni adamı ardıcıl iki gecə seçmək olmaz.', ask: 'Kimi qoruyursunuz?' },
  maniac: { name: 'Manyak', team: 'maniac', line: 'Heç kimin tərəfində deyilsiniz.', rule: 'Tək oynayırsınız və hər gecə bir nəfəri öldürürsünüz. Sona qalan iki nəfərdən biri olsanız, qalib sizsiniz.', ask: 'Bu gecə növbə kimindir?' },
  kamikaze: { name: 'Kamikadze', team: 'town', line: 'Tək getməyəcəksiniz.', rule: 'Şəhərin tərəfindəsiniz. Sizi gecə mafiya və ya komissar vursa və ya dueldə qovsalar, istədiyiniz bir nəfəri özünüzlə aparırsınız. İstəsəniz, “Özünü partlat” düyməsi ilə bunu özünüz istənilən an edirsiniz. Gecə yalnız şübhələndiyiniz adamı qeyd edirsiniz.', ask: 'Kimdən şübhələnirsiniz?' },
  citizen: { name: 'Vətəndaş', team: 'town', line: 'Silahınız yoxdur, amma gözünüz açıqdır.', rule: 'Gizli gücünüz yoxdur. Gecə şübhələndiyiniz adamı qeyd edin, gündüz sözünüzlə şəhəri xilas edin.', ask: 'Kimdən şübhələnirsiniz?' },
};
export const TEAM = { mafia: 'Mafiya tərəfi', town: 'Şəhər tərəfi', maniac: 'Tək oyunçu' };
export const WIN = {
  town: ['Şəhər qalib gəldi', 'Son cinayətkar da tutuldu. Bu gecə küçələr sakitdir.'],
  mafia: ['Mafiya qalib gəldi', 'Artıq onlara qarşı çıxacaq adam qalmayıb. Şəhər onlarındır.'],
  maniac: ['Manyak qalib gəldi', 'Küçədə bir nəfərin addım səsləri qaldı.'],
  draw: ['Heç kim qalmadı', 'Səhər açıldı, amma onu görən olmadı.'],
};
export const ERR = {
  started: 'Bu otaqda oyun artıq başlayıb.', full: 'Otaq doludur: ən çoxu 20 oyunçu.', name: 'Əvvəlcə adınızı yazın.', sex: 'Kişi və ya Qadın seçin.',
  room: 'Aparıcı hələ otaq açmayıb. Bir azdan yenidən basın.', gone: 'O oyun artıq bağlanıb.', few: 'Kart sayı ilə oyunçu sayı uyğun gəlmir.',
  host: 'Bunu yalnız aparıcı edə bilər.', target: 'Bu oyunçunu seçmək olmaz.', phase: 'Bunun vaxtı keçib.',
  silence: 'İndi danışmaq olmaz.', slow: 'Bir az yavaş.', avatar: 'Bu sifəti artıq başqası seçib.', busy: 'Server doludur, bir azdan yenidən yoxlayın.',
  moved: 'Mərhələ dəyişdi, mesaj göndərilmədi.', denied: 'Aparıcı icazə vermədi.', nohost: 'Aparıcının bağlantısı yoxdur, bir azdan yenidən yoxlayın.', claimed: 'Bu yeri artıq başqası istəyir.',
  bad: 'Alınmadı, yenidən yoxlayın.', server: 'Serverdə xəta baş verdi, yenidən yoxlayın.',
};
export const ord = (n) => `${n}-${{ 1: 'ci', 2: 'ci', 3: 'cü', 4: 'cü', 5: 'ci', 6: 'cı', 7: 'ci', 8: 'ci', 9: 'cu' }[n % 10] ?? { 1: 'cu', 2: 'ci', 3: 'cu' }[n / 10]}`;

export const TUNES = {
  theme: ['Qurd yolu', 'Ağır davul, balaban və bağlama. İlk musiqi.'],
  noir: ['Noir caz', 'Kontrabas, fırça və vibrafon. Tüstülü gecə klubu.'],
  waltz: ['Siciliya valsı', 'Mandolina və qarmon. Köhnə mafiya ailəsi.'],
  clock: ['Saat əqrəbi', 'Saat səsi, ürək döyüntüsü, seyrək piano. Ən gərgini.'],
  oud: ['Tənha ud', 'Ud və balaban, ritm çox yüngüldür. Ən sakiti.'],
};
// Gecənin və duelin müddəti (saniyə), game/room.js ilə eynidir.
export const TEMPOS = { fast: ['Sürətli', 21, 21], classic: ['Klassik', 35, 35], long: ['Uzun', 60, 60] };
