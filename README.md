# EJTL võistluspult 1.11

Kolmevõistluse sekretärisüsteem, kohtunike telefonipuldid ja ekraanigraafika.

- **Internetis:** järgi [Renderi seadistusjuhendit](Render-juhend.md). `render.yaml` loob püsiva kettaga veebiteenuse; oma sekretäri parool tuleb määrata teenuse loomisel.
- **Kohalikus võrgus:** Windowsi täispaketis käivita `Kaivita.bat`. Macis/Linuxis `python3 server.py` (Python 3.11+). Juhis failis `ALUSTA.txt`.
- **Uuendus:** lavatagune ekraan vahetab pausi ajal automaatselt võistlusseisu tabeleid. Muudatused on failis `Uuendus-1.11.txt`.

Üks paigaldus hoiab üht võistlust. Veebi- ja kohalik versioon ei sünkrooni omavahel automaatselt. Võistluse saab üle viia programmi allalaaditud `voistlus.sqlite` varukoopiaga.

Veebikihi automaattestid: `pip install -r requirements.txt`, seejärel hoidla juurkaustas `python tests/check_cloud111.py`. Testid kasutavad ajutist andmebaasi ja väljamõeldud sportlasi.
