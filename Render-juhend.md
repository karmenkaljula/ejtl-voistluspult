# EJTL võistluspult 1.11 — internetiversiooni käivitamine

See pakett on Renderisse paigaldamiseks valmis. Veebiaadress tekib pärast seda, kui oled loonud majutuse oma kontol. Üks paigaldus hoiab üht võistlust. Sekretär, kohtunikud, ekraanid ja OBS kasutavad sama serverit.

## 1. Hoia senine võistlus alles

1. Ava oma senine programm.
2. Vali **Ülekanne ja medalid → Failid → Laadi varukoopia**.
3. Salvesta `voistlus.sqlite` arvutisse. See sisaldab sportlasi, LOT-numbreid, gruppe, kaalumisandmeid, katseid ja rekordeid.
4. Hoia vana programm ja varukoopia alles. Ülemineku ajal lõpeta andmete sisestamine vanasse programmi. Veebiversiooni importimise järel jätka sisestamist veebis.

## 2. Pane programm oma GitHubi kontole

Render vajab programmi lähtekoodi hoidlat. Konto saab luua aadressil [github.com](https://github.com).

1. Laadi alla ja paki lahti **EJTL-Render-1.11.zip**.
2. Loo GitHubis **New repository**, nimeks näiteks `ejtl-voistluspult`; vali **Private**.
3. Vali **uploading an existing file** / **Add file → Upload files**.
4. Laadi üles lahtipakitud `EJTL-Render` kausta **sisu**: failid ja `assets` kaust. `render.yaml`, `Dockerfile` ja `web.py` peavad jääma hoidla juurkausta, mitte veel ühe alamkausta sisse.
5. Vajuta **Commit changes**.

Selles paketis ei ole võistlusandmeid ega valmis paroole. Oma `voistlus.sqlite` faili GitHubi üles ei laadita; see imporditakse hiljem programmi sees.

## 3. Loo Renderi majutus

1. Ava [dashboard.render.com](https://dashboard.render.com) ja loo konto või logi sisse.
2. Ühenda oma GitHubi konto ning anna Renderile ligipääs sellele ühele hoid­lale.
3. Vali **New → Blueprint**, vali `ejtl-voistluspult` hoidla ning selle põhiharu (`main`).
4. Render loeb `render.yaml` faili. Seal on juba järgmised seaded:

| Seade | Väärtus |
| --- | --- |
| Teenus | Web Service, Docker |
| Piirkond | Frankfurt |
| Arvutusvõimsus | 0.5 CPU / 512 MB (`0.5c-512mb`) |
| Püsiv ketas | 1 GB, asukoht `/var/data` |
| Andmebaas | `/var/data/voistlus.sqlite` |
| Seisundi kontroll | `/healthz` |
| Automaatsed koodiuuendused | Välja lülitatud |

5. Sisesta küsitud **EJTL_ADMIN_PASSWORD**: vähemalt 12 märgiga sekretäri parool. Kasuta selle programmi jaoks eraldi parooli. Seda ei ole vaja kohtunikele anda.
6. **SECRET_KEY** luuakse automaatselt. Ära muuda seda võistluse ajal: muutmine lõpetab sekretäri sisselogitud seansid.
7. Vaata Renderi kuvatav maksumus üle, lisa vajadusel maksevahend ja loo teenus.
8. Oota, kuni teenuse olek on **Live**. Seejärel avaneb Renderi antud `https://…onrender.com` aadress.

Tasulise teenuse püsiv ketas on vajalik: sellele jäävad võistlusandmed alles ka serveri taaskäivitamisel ja programmi uuendamisel. Renderi väikseim tasuline veebiteenus on kontrollimise hetkel 7 USA dollarit kuus; ketas, võimalik lisaliiklus ja maksud lisanduvad. Täpne hind on Renderi loomise vaates. Tasuta teenuse valimine ei sobi selle andmesalvestusega.

Kui teenuse loomine ebaõnnestub, vaata Renderi **Logs** vaadet. Parooli pikkuse või puuduva muutuja korral kuvatakse seal konkreetne teade. Ära vali Dockerfile'i asemel kohalikku `server.py` käivitust.

## 4. Logi sisse ja impordi senine võistlus

1. Ava teenuse HTTPS-aadress ja sisesta sekretäri parool.
2. Vali **Ekraanid ja failid → Impordi senine võistlus**.
3. Vali varem salvestatud `voistlus.sqlite` ning vajuta **Vaata fail üle**.
4. Kontrolli võistluse nime ja sportlaste arvu.
5. Vajuta **Asenda võistlus valitud failiga**. Enne asendamist salvestatakse veebis olnud võistlusest varukoopia.
6. Kontrolli nimekirja, LOT-numbreid, gruppe, algraskusi, pukikõrgusi ja rekordeid.

Import asendab serveris oleva võistluse; see ei liida kaht võistlust kokku. Kui veebis on pärast eelvaadet andmeid muudetud, tuleb faili eelvaade uuesti avada. Kohtunikud liituvad pärast importi uuesti. Ekraanide vaatamislingid jäävad samaks.

## 5. Ühenda kohtunikud, ekraanid ja OBS

Ava sekretärivaates **Ekraanid ja failid**. Seal kuvatakse kõik õiged lingid ning kohtunike ühenduskood.

| Seade | Mida avada |
| --- | --- |
| Sekretäri arvuti | Teenuse põhileht; logi sisse sekretäri parooliga |
| Kolm kohtuniku telefoni | Kohtuniku link või QR-kood; sisesta ühenduskood ja vali Vasak, Peakohtunik või Parem |
| Ekraan 1 — platvorm | Platvormi link: nimi, raskus, tuled ja kellad |
| Ekraan 2 — lavatagune | Soojendusala link: järjekord ja võistlusseis; pausi ajal automaatsed tabelid |
| Ekraan 3 — kettavahetajad | Laadijate link: kettad, kangi raskus, praegused ja järgmised pukiseaded |
| Spiikri tahvelarvuti | Sama soojendusala link |
| Ülekande arvuti | OBS-i Browser / Brauser allikas: Ülekanne 1 link |

**Kopeeri ekraanilink tervikuna**, kaasa arvatud lõpus olev `#view=…`. See on ainult vaatamiseks ja ei anna tulemuste muutmise õigust. Kohtunikud kasutavad eraldi ühenduskoodi. Sekretäri parooli on vaja ainult sekretäri töökohtadel.

OBS-is lisa brauseriallikas kaamerapildi kohale; lähtekuva sobiv suurus on 1920 × 1080. Ava graafika täielik link, mitte arvuti vana `127.0.0.1` või `172…` aadress. Vaade kasutab läbipaistvat tausta. Kui muudad brauseriallika aadressi, värskenda allikat.

Arvuti külge HDMI-ga ühendatud kolm ekraani võivad olla tavalised monitorid või telerid. Vali Windowsis **Laienda neid kuvasid**, ava iga ekraani jaoks eraldi brauseriaken, tõsta aken õigele ekraanile ja vajuta F11. Internetti vajab neid aknaid käitav arvuti. Telefonid, tahvelarvuti ja eraldi ülekandearvuti vajavad samuti internetti; nad ei pea olema samas Wi-Fi-võrgus.

## 6. Pausiaegsed tabelid

Sekretär valib **Võistlus → Paus minutites → Määra paus**.

- Lavatagune ekraan vahetab **kogu võistluse** kaalukategooriate ja absoluutarvestuste tabeleid iga **15 sekundi järel**. Pikk tabel jagatakse mitmele leheküljele.
- Naiste ja meeste ning eri arvestuste tabelid on eraldi. Võistlusvälised sportlased ei lähe paremusjärjestusse.
- Ülal on **PAUS** ja minutid-sekundid. Tabelites säilivad LOT-number ja kehakaal.
- Tõstetud raskused on valged, algraskused ja kogusumma prognoos hallid. Jooksev GL arvutatakse sooritatud tõstetest.
- Kui aeg lõpeb või sekretär vajutab **Lõpeta paus**, taastub automaatselt tavapärane järjekorra- ja tabelivaade.
- Platvormi ning ülekande senine pausikäitumine säilib.

## 7. Kontroll enne võistlust

Tee proov pärast Renderi teenuse käivitumist päris arvuti, kolme telefoni, ekraanide ja OBS-iga.

1. Ava kõik vaated; kontrolli, et andmed on samast võistlusest.
2. Peakohtunik käivitab kella. Kontrolli nime, raskust ja loendurit.
3. Iga kohtunik annab hääle. Kontrolli kolme tule ja tulemuse ilmumist.
4. Sekretär sisestab järgmise raskuse; kontrolli järjekorda ja kettavahetajate järgmist katset.
5. Määra üheminutiline paus; kontrolli lavataguste tabelite vahetumist ja järjekorra taastumist.
6. Lülita ühe telefoni internet korraks välja ja tagasi sisse. Kontrolli ühenduse taastumist ja värsket katset.
7. Laadi varukoopia ning naiste ja meeste PDF-protokollid.
8. Kui kasutasid päris võistluse koopiat proovimiseks, impordi enne võistlust puhas, kontrollitud võistlusfail uuesti ja ühenda kohtunikud uuesti.

Arenduskeskkonna test ei mõõda võistluspaiga interneti kvaliteeti ega Renderi konto tegelikku jõudlust. Need selguvad selle läbimängu käigus.

## 8. Varukoopiad ja ühenduse katkemine

**Ekraanid ja failid → Laadi varukoopia** salvestab hetkeandmed sinu arvutisse. Tee seda vähemalt enne võistlust, pausidel ja pärast võistlust.

Server teeb andmete muutumisel automaatseid varukoopiaid kuni üks kord minutis ja jätab alles 120 viimast. Need saab alla laadida nupust **Automaatsed varukoopiad**. Serveri enda koopia ei asenda arvutisse salvestatud koopiat.

Internetita uusi otsuseid serverisse saata ei saa. Pult näitab ühenduse viga; ekraanid peidavad aegunud pildi. Ühenduse taastudes loetakse värske seis automaatselt. Katkenud salvestuse järel kontrolli kõigepealt, kas toiming jõudis kohale. Sama automaatne korduspäring rakendatakse serveris ainult üks kord.

Kui internet pikemalt puudub, saab kohalikku versiooni jätkata viimati arvutisse laaditud varukoopiast:

1. Peata sisestamine veebiversioonis ja pane viimase varukoopia järel tehtud katsed kirja.
2. Paki kohalik **EJTL-voistluspult-1.11.zip** eraldi kausta.
3. Kopeeri varukoopia `voistlus.sqlite` nimega `Kaivita.bat` kõrvale enne käivitamist.
4. Käivita kohalik programm ning ühenda seadmed ühisesse kohalikku võrku; kasuta kohaliku programmi linke ja uut kohtunikukoodi.
5. Kanna puuduvad katsed sekretäri parandustega sisse.

Veebi- ja kohalik versioon ei sünkrooni omavahel automaatselt. Jätka korraga ühes versioonis. Kohalik varuplaan vajab kohalikku võrku, näiteks ruuterit.

## Tehniline teave

- Sama Pythonis võistlusloogika, eraldi Flask/Gunicorni veebikiht.
- Üks Gunicorni tööprotsess, neli lõime. SQLite kirjutamine ja korduspäringute tuvastamine on ühises tehingus.
- Sekretäri sisselogimine kestab kuni 16 tundi; paroolimuutus lõpetab vanad seansid.
- Kohtuniku hääl on endiselt seotud katse ja põlvkonnatunnusega. Eelmise katse hilinenud hääl ei kandu järgmisele.
- Andmed ja ühendustunnused säilivad püsival kettal. Allalaaditud varukoopia sisaldab võistlusandmeid, mitte veebiserveri pääsutunnuseid.
- Automaatne paigaldamine on välja lülitatud. Koodiuuendus tehakse Renderis käsitsi; ära käivita seda poolelioleva katse ajal.
- Oma domeeni lisamisel määra `EJTL_PUBLIC_URL` selle domeeni täielikuks HTTPS-aadressiks ning kasuta kõigis seadmetes sama domeeni.

Ametlikud allikad, kontrollitud 11.12.2026: [Renderi Blueprint](https://render.com/docs/blueprint-spec), [püsivad kettad](https://render.com/docs/disks), [keskkonnamuutujad](https://render.com/docs/environment-variables), [hinnakiri](https://render.com/pricing).
