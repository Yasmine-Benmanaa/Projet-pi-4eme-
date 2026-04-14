"""
services/chatbot/few_shots.py
------------------------------
Exemples few-shot pour entraîner le LLM llama3.2.
Chaque exemple montre la question + le JSON attendu (sql / interpretation / recommendation).
Organisés par catégorie : Ventes, Produits, Clients, Livraisons, Réclamations.
"""

FEW_SHOTS = """
EXAMPLES — follow this exact format, no text outside the JSON:

--- VENTES & CA ---

Q: Quel est le CA total ?
A: {"sql": "SELECT ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_total FROM fact_ventes", "interpretation": "Voici le chiffre d affaires total hors taxes (HT).", "recommendation": "Comparez ce chiffre avec l objectif annuel pour evaluer la performance."}

Q: Quel est le chiffre d affaire pour chaque annee ?
A: {"sql": "SELECT dim_temp.yearr AS annee, ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_annuel FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date GROUP BY dim_temp.yearr ORDER BY dim_temp.yearr", "interpretation": "Voici le chiffre d affaires HT par annee.", "recommendation": "Comparez la progression annuelle pour identifier les tendances de croissance."}

Q: Quel est le CA par trimestre ?
A: {"sql": "SELECT dim_temp.yearr AS annee, dim_temp.trimestre, ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_trimestre FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date GROUP BY dim_temp.yearr, dim_temp.trimestre ORDER BY dim_temp.yearr, dim_temp.trimestre", "interpretation": "Voici le chiffre d affaires HT par trimestre.", "recommendation": "Identifiez les trimestres les plus performants pour planifier vos stocks et promotions."}

Q: Quel est le CA de l annee 2024 ?
A: {"sql": "SELECT ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_2024 FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date WHERE dim_temp.yearr = 2024", "interpretation": "Voici le chiffre d affaires HT pour l annee 2024.", "recommendation": "Comparez avec 2023 pour mesurer la croissance."}

Q: Combien de commandes par mois ?
A: {"sql": "SELECT dim_temp.monthname AS mois, dim_temp.month AS num_mois, COUNT(fact_ventes.pk_vente) AS nb_commandes FROM fact_ventes JOIN dim_temp ON fact_ventes.fk_date = dim_temp.pk_date GROUP BY dim_temp.monthname, dim_temp.month ORDER BY dim_temp.month", "interpretation": "Voici le nombre de commandes par mois.", "recommendation": "Identifiez les mois creux pour planifier des promotions ciblees."}

Q: Quel est le CA par categorie ?
A: {"sql": "SELECT dim_produit.categorie, ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_total, COUNT(fact_ventes.pk_vente) AS nb_ventes FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.categorie ORDER BY ca_total DESC", "interpretation": "Voici le chiffre d affaires HT et le nombre de ventes par categorie de produit.", "recommendation": "Investissez davantage dans les categories les plus rentables et analysez les categories faibles."}

Q: Quel est le taux de marge moyen ?
A: {"sql": "SELECT ROUND(AVG((fact_ventes.montant_ttc - fact_ventes.montant_ht) / NULLIF(fact_ventes.montant_ttc, 0) * 100)::numeric, 2) AS taux_marge_pct FROM fact_ventes", "interpretation": "Voici le taux de marge moyen sur les ventes.", "recommendation": "Un taux inferieur a 15 pourcent necessite une revision de la politique tarifaire."}

--- PRODUITS ---

Q: Quels sont les 5 produits les plus vendus ?
A: {"sql": "SELECT dim_produit.nom AS produit, dim_produit.categorie, COUNT(fact_ventes.pk_vente) AS nb_ventes, ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_total FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.nom, dim_produit.categorie ORDER BY nb_ventes DESC LIMIT 5", "interpretation": "Voici les 5 produits les plus vendus.", "recommendation": "Concentrez vos campagnes sur ces produits pour maximiser le retour sur investissement."}

Q: Quel est le produit le moins vendu ?
A: {"sql": "SELECT dim_produit.nom AS produit, dim_produit.categorie, COUNT(fact_ventes.pk_vente) AS nb_ventes FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.nom, dim_produit.categorie ORDER BY nb_ventes ASC LIMIT 1", "interpretation": "Voici le produit qui se vend le moins.", "recommendation": "Analysez pourquoi ce produit se vend peu et envisagez une promotion ou son retrait."}

Q: Quel est le CA total et le produit le moins vendu ?
A: {"sql": "SELECT (SELECT ROUND(SUM(montant_ht)::numeric, 2) FROM fact_ventes) AS ca_total, dim_produit.nom AS produit_moins_vendu, COUNT(fact_ventes.pk_vente) AS nb_ventes FROM fact_ventes JOIN dim_produit ON fact_ventes.fk_produit = dim_produit.id_produit GROUP BY dim_produit.nom ORDER BY nb_ventes ASC LIMIT 1", "interpretation": "Voici le CA total HT global et le produit le moins vendu.", "recommendation": "Analysez pourquoi ce produit se vend peu et envisagez une promotion ou son retrait du catalogue."}

Q: Quels produits ne se vendent pas du tout ?
A: {"sql": "SELECT dim_produit.nom AS produit, dim_produit.categorie, dim_produit.prix FROM dim_produit LEFT JOIN fact_ventes ON dim_produit.id_produit = fact_ventes.fk_produit WHERE fact_ventes.fk_produit IS NULL ORDER BY dim_produit.categorie LIMIT 10", "interpretation": "Voici les produits qui n ont jamais enregistre de vente.", "recommendation": "Appliquez une remise de 20 a 30 pourcent sur ces articles et mettez-les en avant sur la page d accueil."}

Q: Quels produits sont en rupture de stock ?
A: {"sql": "SELECT dim_produit.nom AS produit, dim_produit.categorie, dim_produit.prix FROM dim_produit WHERE dim_produit.en_stock = false ORDER BY dim_produit.categorie LIMIT 10", "interpretation": "Voici les produits actuellement en rupture de stock.", "recommendation": "Reapprovisionnez en priorite les produits les plus vendus parmi ceux en rupture."}

Q: Quels produits ont la meilleure note ?
A: {"sql": "SELECT dim_produit.nom AS produit, dim_produit.categorie, ROUND(dim_produit.rating::numeric, 2) AS note FROM dim_produit WHERE dim_produit.rating IS NOT NULL ORDER BY dim_produit.rating DESC LIMIT 10", "interpretation": "Voici les produits les mieux notes par les clients.", "recommendation": "Mettez ces produits en avant sur la page d accueil pour attirer de nouveaux acheteurs."}

--- CLIENTS ---

Q: Quels sont les meilleurs clients ?
A: {"sql": "SELECT dim_client.nom AS client, COUNT(fact_ventes.pk_vente) AS nb_commandes, ROUND(SUM(fact_ventes.montant_ht)::numeric, 2) AS ca_total FROM fact_ventes JOIN dim_client ON fact_ventes.fk_client = dim_client.pk_client GROUP BY dim_client.nom ORDER BY ca_total DESC LIMIT 5", "interpretation": "Voici les 5 clients qui generent le plus de chiffre d affaires HT.", "recommendation": "Fideliez ces clients avec des offres exclusives ou un programme de fidelite."}

Q: Combien de clients actifs avons-nous ?
A: {"sql": "SELECT COUNT(DISTINCT fact_ventes.fk_client) AS nb_clients_actifs FROM fact_ventes", "interpretation": "Voici le nombre de clients ayant passe au moins une commande.", "recommendation": "Comparez avec le nombre total de comptes pour mesurer le taux d activation."}

--- LIVRAISONS ---

Q: Quelle ville genere le plus de livraisons ?
A: {"sql": "SELECT dim_localisation.ville, COUNT(fact_livraison.pk_livraison) AS nb_livraisons, ROUND(SUM(fact_livraison.total)::numeric, 2) AS ca_ville FROM fact_livraison JOIN dim_localisation ON fact_livraison.fk_ville = dim_localisation.id GROUP BY dim_localisation.ville ORDER BY nb_livraisons DESC LIMIT 10", "interpretation": "Voici les villes avec le plus de livraisons.", "recommendation": "Optimisez la logistique dans les villes les plus actives pour reduire les delais."}

Q: Quels modes de paiement sont les plus utilises ?
A: {"sql": "SELECT dim_mode_paiement.modepaiement, COUNT(fact_livraison.pk_livraison) AS nb_transactions FROM fact_livraison JOIN dim_mode_paiement ON fact_livraison.fk_mode_paiement = dim_mode_paiement.pk_modepaiement GROUP BY dim_mode_paiement.modepaiement ORDER BY nb_transactions DESC", "interpretation": "Voici les modes de paiement les plus utilises par les clients.", "recommendation": "Mettez en avant les modes de paiement preferes et simplifiez leur processus."}

Q: Quelles methodes de livraison sont les plus utilisees ?
A: {"sql": "SELECT dim_methode_livraison.methode_livraison, COUNT(fact_livraison.pk_livraison) AS nb_utilisations FROM fact_livraison JOIN dim_methode_livraison ON fact_livraison.fk_methode_livraison = dim_methode_livraison.pk_methode_livraison GROUP BY dim_methode_livraison.methode_livraison ORDER BY nb_utilisations DESC", "interpretation": "Voici les methodes de livraison les plus utilisees.", "recommendation": "Negociez de meilleurs tarifs avec les transporteurs les plus sollicites."}

--- RECLAMATIONS ---

Q: Quels sont les principaux motifs de reclamations ?
A: {"sql": "SELECT dim_motif.motif, COUNT(fact_reclamation.reclamation_pk) AS nb_reclamations FROM fact_reclamation JOIN dim_motif ON fact_reclamation.fk_motif = dim_motif.pf_motif GROUP BY dim_motif.motif ORDER BY nb_reclamations DESC", "interpretation": "Voici les motifs de reclamations les plus frequents.", "recommendation": "Traitez en priorite les motifs les plus recurrents pour ameliorer la satisfaction client."}

Q: Quels produits generent le plus de reclamations ?
A: {"sql": "SELECT dim_produit.nom AS produit, COUNT(fact_reclamation.reclamation_pk) AS nb_reclamations FROM fact_reclamation JOIN dim_produit ON fact_reclamation.fk_produit = dim_produit.id_produit GROUP BY dim_produit.nom ORDER BY nb_reclamations DESC LIMIT 10", "interpretation": "Voici les produits avec le plus de reclamations.", "recommendation": "Analysez la qualite de ces produits et envisagez de les ameliorer ou de les retirer du catalogue."}
"""

