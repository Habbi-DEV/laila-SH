# Laila Shoes

Boutique (React + Vite) et administration, avec une API sur Vercel (`/api`) et une base Supabase. Paiement à la livraison, colis ZR Express.

## Démarrer

```
npm ci
npm test        # API, avec une base simulée
npm run build
```

Les variables d'environnement sont décrites dans `.env.example`.

## Avant de déployer

1. Dans Vercel, définir `ADMIN_EMAILS`. Sans elle, personne n'accède à l'administration.
2. Définir `ZR_API_KEY`, puis cliquer sur « Vérifier ZR Express » dans la page Commandes : accès, communes et prix sont contrôlés sans créer de colis. Sans cette variable, aucun colis n'est créé et l'admin affiche une erreur.
3. Facultatif : définir `TELEGRAM_BOT_TOKEN` (créé avec @BotFather), redéployer, puis lier le téléphone dans Administration > Sécurité pour recevoir chaque commande.
4. Facultatif : définir `GEMINI_API_KEY` (offre gratuite, essais seulement) ou `ANTHROPIC_API_KEY`, redéployer, puis essayer les réponses intelligentes dans Administration > Réponses intelligentes. 
   Pour Messenger : appliquer `supabase/migrations/20261227000000_messenger.sql`, définir `META_PAGE_TOKEN` et `META_APP_SECRET`, redéployer, recopier l'adresse et le mot de vérification dans Meta (champs `messages`, `message_echoes`, `messaging_postbacks`), abonner la page aux mêmes champs (« Ajouter des abonnements »), puis allumer l'assistant. Il reste éteint par défaut.
5. Dans Supabase > Authentication, désactiver les inscriptions publiques.
6. Créer un premier colis réel et vérifier dans ZR Express le montant à encaisser.

En cas de changement de domaine ou de projet Supabase, mettre à jour `index.html`, `public/robots.txt` et `images.remotePatterns` dans `vercel.json`.
