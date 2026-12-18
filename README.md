# Bon Prix Agro

Application web progressive pour consulter et gérer localement des relevés de prix agricoles au Sénégal. Aucun relevé de démonstration ni prix estimé n'est préchargé.

## Lancer l’application

Les service workers (nécessaires au mode hors ligne) fonctionnent sur `localhost` ou en HTTPS. Depuis ce dossier, lancez par exemple :

```sh
python3 -m http.server 8000
```

Ouvrez ensuite `http://localhost:8000`. Après le premier chargement en ligne, l’application peut être installée depuis le navigateur et son interface reste disponible hors ligne.

## Données et limites du mode hors ligne

- Les relevés et le panier sont stockés dans le stockage local du navigateur; ils ne sont ni synchronisés ni partagés avec un autre appareil.
- Utilisez **Exporter les relevés (CSV)** pour sauvegarder les données, puis importez le fichier sur l’appareil cible.
- L’import CSV prend en charge les colonnes `Produit,Categorie,Region,Departement,Commune,Marche,Prix,Unite,Type,Vendeur,Date`. La région doit correspondre à l'une des 14 régions proposées, et la date au format `AAAA-MM-JJ`. Un tableau JSON de relevés est aussi accepté.
- Les liens WhatsApp nécessitent une connexion. Les relevés et le panier restent utilisables hors ligne.
- La gestion des relevés n'est pas protégée par mot de passe: une application statique hors ligne ne peut pas fournir une authentification fiable.
