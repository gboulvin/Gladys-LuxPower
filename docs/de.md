# LuxPower

Überwachen und steuern Sie Ihre **LuxPower**-Hybrid-Solarwechselrichter (SNA,
LXP-LB, LXP-12K, LXP-3600 ACS…) und deren Batterien in Gladys:
Solarproduktion, Batteriestand, Netzbezug/-einspeisung, Hausverbrauch,
Batteriemodus, Szenen und ein Dashboard-Widget.

Die Integration funktioniert **über die Cloud** (LuxPower-View-Konto),
**lokal** (WLAN/LAN-Datenlogger am Wechselrichter) oder beides. Sie ist in
allen Ländern nutzbar, in denen LuxPower vertrieben wird: Wählen Sie den
Cloud-Server Ihrer Region.

## Funktionen

Ein Gerät pro Wechselrichter mit:

| Funktion                                                   | Typ                   |
| ---------------------------------------------------------- | --------------------- |
| Solarproduktion, heute, Produktionszähler                  | Sensoren (W, kWh)     |
| Batteriestand, Lade- / Entladeleistung                     | Sensoren (%, W)       |
| Zähler geladene / entladene Energie                        | Sensoren (kWh)        |
| Batteriespannung und -temperatur                           | Sensoren (V, °C)      |
| Netzbezug / -einspeisung (Leistung und Zähler)             | Sensoren (W, kWh)     |
| Netzspannung, Netz verfügbar                               | Sensoren (V, ja/nein) |
| Wechselrichterausgang, Notstromausgang (EPS)               | Sensoren (W)          |
| Hausverbrauch, Wechselrichtertemperatur                    | Sensoren (W, °C)      |
| **Netzladung (AC)**, **Zwangsladung**, **Zwangsentladung** | Schalter (steuerbar)  |

## Konfiguration

### Cloud (LuxPower View)

1. Öffnen Sie den Reiter **Konfiguration** der Integration.
2. Wählen Sie den in der LuxPower-View-App angezeigten **Cloud-Server**
   (Europa für die meisten europäischen Anlagen, USA, Amerika, Asien-Pazifik,
   Naher Osten & Afrika, China) — oder „Andere“ mit der URL Ihres Portals.
3. Geben Sie **Konto** und **Passwort** der LuxPower-View-App ein. Tipp:
   Legen Sie in der App ein eigenes Konto an und teilen Sie Ihre Anlage damit.
4. Speichern: Alle Wechselrichter des Kontos erscheinen im Reiter
   **Erkennung**.

### Lokal (WLAN/LAN-Datenlogger)

Die lokale Verbindung spricht über den Datenlogger auf TCP-Port 8000 direkt
mit dem Wechselrichter, ohne Cloud: schneller und auch ohne Internet
funktionsfähig.

1. Vergeben Sie dem Datenlogger eine **feste IP-Adresse** im Router.
2. Geben Sie seine **IP-Adresse**, seine **Seriennummer** (10 Zeichen, auf
   dem Etikett des Datenloggers) und die **Seriennummer des Wechselrichters**
   (10 Zeichen, in der App oder auf dem Etikett) ein. Port 8000 beibehalten.
3. Speichern.

Sind beide Verbindungen eingerichtet, bestimmt der Schalter **Lokale
Verbindung bevorzugen** den zuerst genutzten Kanal. Die Gerätekarte zeigt den
tatsächlich genutzten Kanal: Ein oranger Punkt bedeutet, dass der bevorzugte
Kanal ausgefallen ist und der andere übernommen hat.

Das **Aktualisierungsintervall** legt fest, wie oft gelesen wird (mindestens
eine Minute). Die **Schwelle für niedrigen Akkustand** steuert den Auslöser
„Akku niedrig“.

## Aktionen

- **Verbindung testen** — meldet sich an / erreicht den Datenlogger, liest
  jeden Wechselrichter und zeigt Batteriestand und Solarleistung.
- **Batteriemodus ändern** — wendet einen Modus auf einen Wechselrichter an.

### Batteriemodi

- **Eigenverbrauch** — Normalbetrieb: Die Batterie speichert den
  Solarüberschuss und versorgt das Haus.
- **Netzladung (AC)** — Die Batterie darf auch aus dem Netz laden (im im
  Wechselrichter eingestellten Zeitfenster und Limit).
- **Zwangsladung** — Die Batterie lädt vorrangig.
- **Zwangsentladung** — Die Batterie entlädt (ins Haus und ins Netz).

## Szenen

Auslöser (Szeneneditor, Kategorie **Integrationen**, Gladys 5.1 oder neuer):

- **Netzausfall** / **Netz wiederhergestellt** — der Wechselrichter hat das
  öffentliche Netz verloren / wiedergefunden.
- **Akku niedrig** — der Batteriestand ist unter die Schwelle gefallen.
- **Akku voll** — die Batterie hat 100 % erreicht.

Jeder Auslöser kann auf einen Wechselrichter beschränkt werden und stellt
`{{triggerEvent.data.battery_level}}`, `{{triggerEvent.data.grid_voltage}}`
und `{{triggerEvent.data.serial}}` bereit.

Aktionen:

- **Batteriemodus einstellen** — meldet, ob der Modus angewendet wurde.
- **Batteriegrenzen einstellen** — Stopp der Netzladung, Entladeschluss,
  Lade- und Entladeleistung (nur ausgefüllte Werte werden geändert).
- **Wechselrichter auslesen** — aktuelle Werte (Batterie, Solar, Haus,
  Netzbezug/-einspeisung, Batterieleistung, Netz verfügbar, Modus) für die
  folgenden Aktionen.

Beispiel: _Um 2 Uhr bei günstigem Tarif auf „Netzladung“ schalten und bei
80 % stoppen; um 6 Uhr zurück zu „Eigenverbrauch“._

## Dashboard

Fügen Sie das Widget **LuxPower-Übersicht** hinzu: Batterieanzeige, Solar,
Haus und Netzbezug live, Verbindung, Netzstatus, Batteriemodus,
Tagesproduktion, 24-Stunden-Diagramm und zwei Schaltflächen (Laden erzwingen
/ zurück zum Eigenverbrauch). Bei mehreren Wechselrichtern wählen Sie ihn in
den Widget-Einstellungen.

## Fehlerbehebung

- **Anmeldung abgelehnt**: Serverregion und Zugangsdaten in der
  LuxPower-View-App prüfen.
- **Datenlogger antwortet nicht**: IP-Adresse prüfen, ob der Datenlogger im
  selben Netz wie Gladys ist, und beide Seriennummern. Manche Firmwares
  erlauben nur einen lokalen Client gleichzeitig: andere lokale Tools
  schließen.
- Logs: Gladys-Oberfläche → Logs der Integration, mit `LOG_LEVEL=debug` für
  Details.

## Datenschutz

Das Passwort wird in Gladys als Geheimnis gespeichert und nur an den
gewählten LuxPower-Server gesendet. Die lokale Verbindung verlässt Ihr Netz
nie.
