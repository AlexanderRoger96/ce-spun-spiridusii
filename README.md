# Ce spun Spiridușii

Joc în stilul „Ce spun românii” / Family Feud, jucat online:
- **Ecran TV**: laptopul conectat la TV. Aici rulează jocul (tabla, X-urile, scorurile, animațiile și sunetele).
- **2 telefoane de echipă**: buzzer, vieți, status.
- **Telefonul moderatorului**: validezi răspunsurile, dai X, alegi Joacă/Pasează, ai Undo.

Telefoanele se conectează prin internet (Wi-Fi sau date mobile), deci nu trebuie să fie pe aceeași rețea.
Site-ul e static: nu are server și nu are build.

## Publicare, o singură dată (aproximativ 10 minute)

### 1. Supabase (sincronizarea în timp real)
1. Intră pe supabase.com și creează un proiect nou (planul gratuit e suficient).
2. Deschide **Project Settings → API** și copiază **Project URL** și cheia **anon / publishable**.
3. Pune-le în `config.js`:
   ```js
   window.CSR_CONFIG = {
     supabaseUrl: 'https://xxxx.supabase.co',
     supabaseAnonKey: 'eyJ...',
   };
   ```
   Cheia anon e publică prin design, deci e în regulă să stea în cod.
4. Jocul folosește doar Realtime Broadcast, deci nu trebuie să creezi tabele.
   Dacă telefoanele nu se conectează: **Project Settings → Realtime**. Verifică să fie activ „Allow public access” (sau „Private channels only” să fie dezactivat).

### 2. GitHub
Creează un repository nou și urcă tot conținutul acestui folder, cu `config.js` completat.

### 3. Hosting (alege una)
- **Vercel**: Add New → Project → importă repo-ul → Framework: *Other* → Deploy. Primești un link de tipul `ce-spun-spiridusii.vercel.app`.
- **GitHub Pages**: în repo, Settings → Pages → Branch: `main` / root → Save.

## Cum pornești un joc
1. Pe laptopul conectat la TV deschizi `link-ul-tău/tv.html`. Apeși **F** pentru fullscreen și **dai un click** pe ecran ca să pornească sunetul.
2. Pe TV apar codul jocului (ex. `HXYM`) și 3 QR-uri:
   - **Echipa Roșie** și **Echipa Verde**: le scanează echipele.
   - **Moderator**: îl scanezi tu (dispare de pe ecran după ce te conectezi).
3. Cine nu poate scana intră pe link-ul principal și introduce codul.
4. De pe telefonul tău setezi numele echipelor și apeși **Începe jocul**.

Codul rămâne același dacă dai refresh la TV. Jocul se salvează în browserul laptopului, deci un refresh nu pierde nimic. „Cod nou” (în lobby) generează o cameră nouă.

## Ce e nou
- **Jucători și prezentarea echipelor**: în lobby, fiecare echipă își scrie jucătorii (de pe telefonul echipei sau de la moderator). La start, TV-ul prezintă echipele, cu „VS”.
- **Face-off pe rotație**: în fiecare rundă vine la pupitru următorul jucător din listă (🎤 apare pe TV, pe telefonul echipei și la moderator).
- **Banii rapizi** (finala, opțională, după runda 7): 2 jucători din echipa câștigătoare, 5 întrebări, 20 și 25 de secunde, ținta 200 de puncte.
  - Cât joacă primul, al doilea iese din cameră; răspunsurile primului se ascund pe TV cât joacă al doilea.
  - Moderatorul apasă răspunsul spus, „Nu e pe listă” (butonul roșu) sau „Pas”; dacă al doilea repetă un răspuns, TV-ul dă „Repetat!”.
  - La final, moderatorul dezvăluie răspunsurile unul câte unul.
- **Regizor**: butoane pe telefonul moderatorului pentru aplauze, tobe, suspans, „Ooo…”, ding, buzzer și fanfară, redate pe TV.
- **„Arată întrebarea pe TV”** separat de deschiderea buzzerelor.
- **Animații noi**: tabla se aprinde slot cu slot la începutul rundei, iar punctele zboară din răspuns în bancă.
- **Sunete proprii (opțional)**: pune fișiere .mp3 în folderul `sounds/` (lista de nume e în `sounds/CITESTE.txt`); cele lipsă rămân sintetizate.

## Regulile (7 runde: 1–4 normale, 5–6 duble, 7 triplă)
1. **Pregătire**: citești întrebarea pe telefon (o poți schimba), apoi apeși **Deschide buzzerele**. Abia atunci apare și pe TV.
2. **Face-off**: primul buzzer răspunde. Apeși răspunsul spus sau **✕**.
   - Răspunsul nr. 1 câștigă direct controlul.
   - Altfel răspunde și cealaltă echipă, iar răspunsul mai bun câștigă.
   - Dacă niciuna nu nimerește: **Redeschide buzzerele**.
3. **Joacă / Pasează**: apeși ce aleg cei care au câștigat face-off-ul.
4. **Joc**: apeși răspunsurile corecte. Al 3-lea **✕** pornește furtul.
5. **Furt**: apeși răspunsul dacă e pe listă (furt reușit) sau **✕ FURT RATAT**.
6. **Final de rundă**: poți dezvălui restul răspunsurilor, apoi treci la runda următoare.

**Undo** anulează ultima acțiune. În ⚙️ ai scor manual și opțiunea de a reveni în lobby.

## Întrebările
- `data/questions.json` conține 157 de întrebări importate din Excel.
- Întrebările jucate nu se repetă până nu se termină baza. Istoricul se resetează din lobby.
- Pentru a reimporta din Excel (coloane: ID întrebare | Întrebare | Poziție | Răspuns | Punctaj):
  ```
  npm install
  npm run import -- "baza.xlsx"
  ```

## Test fără Supabase
Dacă lași `config.js` gol, jocul merge în mod de test: TV-ul, moderatorul și echipele, deschise în tab-uri diferite ale aceluiași browser, comunică între ele. E util ca să vezi jocul înainte de publicare (de exemplu cu `npx serve .`).
