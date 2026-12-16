# De website zelf aanpassen

Ga naar **/edit/** op de site (de voorbeeldsite of omajong.nl/edit/). De eerste keer vraagt de editor een GitHub-sleutel
(fine-grained, alleen oma-mahjong, Contents: Read and write); de stappen staan op het scherm. De sleutel blijft alleen in die
browser. Opslaan maakt een commit op `editBranch` uit `config.json`; de voorbeeldsite is ±2 minuten later bijgewerkt.

Zonder internet kan het ook: open `editor.html` uit deze map in Chrome of Edge, klik **Map openen** en kies `oma-mahjong`.

1. (Alleen lokaal) kies de map. De browser vraagt één keer of de editor mag opslaan.
2. Kies **English** of **Nederlands** en de pagina. **Telefoon** en **Computer** laten zien hoe het er op elk scherm uitziet.
3. Klik op een tekst en typ. Prijzen, e-mailadressen en links (lichtblauw) komen uit `config.json` en veranderen hier niet.
4. Klik op een blok, afbeelding of regel en zet het met **Omhoog** en **Omlaag** op een andere plek. **Groter blok** pakt het hele stuk eromheen, bijvoorbeeld een hele sectie. **Dupliceren** en **Weg** werken op wat oranje omlijnd is.
5. Bij een afbeelding kies je rechts een andere uit `assets/`.
6. **Opslaan** schrijft het paginabestand terug. **Ongedaan** gaat stap voor stap terug zolang je nog niet van pagina wisselt.

Engels en Nederlands zijn aparte pagina's: een verplaatsing doe je in allebei.
De editor zet niets online. Een wijziging komt op de site na een push naar de branch (een voorbeeldsite van 7 dagen) en pas live na de publicatie.
