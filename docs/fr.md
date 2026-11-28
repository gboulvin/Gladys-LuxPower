# LuxPower

Supervisez et pilotez depuis Gladys vos onduleurs solaires hybrides
**LuxPower** (SNA, LXP-LB, LXP-12K, LXP-3600 ACS…) et leurs batteries :
production solaire, niveau de batterie, import/export réseau, consommation de
la maison, mode de la batterie, scènes et widget de tableau de bord.

L'intégration fonctionne **via le cloud** (compte LuxPower View), **en
local** (datalogger WiFi/LAN branché sur l'onduleur), ou les deux. Elle est
utilisable dans tous les pays où LuxPower est distribué : choisissez le
serveur cloud de votre région.

## Ce que vous obtenez

Un appareil par onduleur, avec :

| Fonctionnalité                                                 | Type                       |
| -------------------------------------------------------------- | -------------------------- |
| Production solaire, du jour, index de production               | Capteurs (W, kWh)          |
| Niveau de batterie, puissance de charge / décharge             | Capteurs (%, W)            |
| Index d'énergie chargée / déchargée                            | Capteurs (kWh)             |
| Tension et température de la batterie                          | Capteurs (V, °C)           |
| Puissance et index d'import / export réseau                    | Capteurs (W, kWh)          |
| Tension réseau, réseau disponible                              | Capteurs (V, oui/non)      |
| Sortie onduleur, sortie de secours (EPS)                       | Capteurs (W)               |
| Consommation de la maison, température de l'onduleur           | Capteurs (W, °C)           |
| **Charge réseau (AC)**, **charge forcée**, **décharge forcée** | Interrupteurs (pilotables) |

## Configuration

### Cloud (LuxPower View)

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Choisissez le **serveur cloud** indiqué dans l'application LuxPower View
   (Europe pour la plupart des installations européennes, États-Unis,
   Amériques, Asie-Pacifique, Moyen-Orient et Afrique, Chine) — ou « Autre »
   avec l'URL de votre portail.
3. Saisissez le **compte** et le **mot de passe** de l'application LuxPower
   View. Astuce : créez un compte dédié dans l'application et partagez-lui
   votre station.
4. Enregistrez : tous les onduleurs du compte apparaissent dans l'onglet
   **Découverte**.

### Local (datalogger WiFi/LAN)

La connexion locale dialogue avec l'onduleur via son datalogger sur le port
TCP 8000, sans le cloud : plus rapide, et toujours fonctionnelle quand
internet est coupé.

1. Attribuez une **adresse IP fixe** au datalogger dans votre box.
2. Saisissez son **adresse IP**, son **numéro de série** (10 caractères, sur
   l'étiquette du datalogger) et le **numéro de série de l'onduleur** (10
   caractères, dans l'application ou sur l'étiquette). Laissez le port à 8000.
3. Enregistrez.

Avec les deux connexions, l'interrupteur **Préférer la connexion locale**
choisit le canal utilisé en premier. La carte de l'appareil affiche le canal
réellement utilisé : un point orange signale que le canal préféré a échoué et
que l'autre a pris le relais.

L'**intervalle de rafraîchissement** fixe la fréquence de lecture (une minute
minimum). Le **seuil de batterie faible** pilote le déclencheur « Batterie
faible ».

## Actions

- **Tester la connexion** — se connecte au compte / au datalogger, lit chaque
  onduleur et affiche son niveau de batterie et sa puissance solaire.
- **Changer le mode de la batterie** — applique un mode à un onduleur.

### Modes de la batterie

- **Autoconsommation** — fonctionnement normal : la batterie stocke le
  surplus solaire et alimente la maison.
- **Charge réseau (AC)** — la batterie peut aussi se charger depuis le réseau
  (dans la plage horaire et la limite configurées dans l'onduleur).
- **Charge forcée** — la batterie se charge en priorité.
- **Décharge forcée** — la batterie se décharge (vers la maison et le réseau).

## Scènes

Déclencheurs (éditeur de scènes, catégorie **Intégrations**, Gladys 5.1 ou
plus récent) :

- **Coupure du réseau** / **Retour du réseau** — l'onduleur a perdu /
  retrouvé le réseau public.
- **Batterie faible** — le niveau est passé sous le seuil.
- **Batterie pleine** — la batterie a atteint 100 %.

Chaque déclencheur peut être limité à un onduleur et expose
`{{triggerEvent.data.battery_level}}`, `{{triggerEvent.data.grid_voltage}}`
et `{{triggerEvent.data.serial}}`.

Actions :

- **Régler le mode de la batterie** — indique si le mode a été appliqué.
- **Régler les limites de la batterie** — arrêt de la charge réseau, seuil de
  fin de décharge, puissances de charge et de décharge (seules les valeurs
  renseignées sont modifiées).
- **Lire l'onduleur** — valeurs fraîches (batterie, solaire, maison, import /
  export, puissance batterie, réseau disponible, mode) pour les actions
  suivantes.

Exemple : _à 2 h, si le tarif est bas, passer la batterie en « Charge réseau »
et arrêter la charge à 80 % ; à 6 h, revenir en « Autoconsommation »._

## Tableau de bord

Ajoutez le widget **Aperçu LuxPower** : jauge de batterie, solaire, maison et
import réseau en direct, connexion, état du réseau, mode de la batterie,
production solaire du jour, graphique sur 24 h et deux boutons (forcer la
charge / revenir en autoconsommation). Choisissez l'onduleur dans les réglages
du widget si vous en avez plusieurs.

## Dépannage

- **Connexion refusée** : vérifiez la région du serveur et les identifiants
  dans l'application LuxPower View.
- **Le datalogger ne répond pas** : vérifiez l'adresse IP, que le datalogger
  est sur le même réseau que Gladys, et les deux numéros de série. Certains
  firmwares n'acceptent qu'un client local à la fois : fermez les autres
  outils locaux.
- Logs : interface Gladys → logs de l'intégration, avec `LOG_LEVEL=debug` pour
  le détail.

## Confidentialité

Le mot de passe est stocké dans Gladys comme secret et n'est envoyé qu'au
serveur LuxPower choisi. La connexion locale ne quitte jamais votre réseau.
