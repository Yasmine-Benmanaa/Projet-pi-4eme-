"""
services/chatbot/schema.py
--------------------------
Définition du schéma du Data Warehouse Sougui.TN.
Injecté dans le system prompt pour guider le LLM.
"""

DW_SCHEMA = """
You have access to a Data Warehouse for Sougui.TN (e-commerce, Tunisia).
Use ONLY these exact table and column names (PostgreSQL syntax, all lowercase):

fact_ventes (pk_vente, fk_date, fk_client, fk_produit, montant_ht,
             montant_tva, montant_ttc, fk_type_vente)
fact_livraison (pk_livraison, fk_date, fk_client, fk_ville,
                fk_methode_livraison, fk_mode_paiement, quantity, total, fk_produit)
fact_reclamation (reclamation_pk, fk_client, fk_date, fk_produit,
                  fk_motif, quantite, prix)
fact_achat (pk_achat, fk_fournisseur, fk_date, fk_mode,
            montantht, tva, montanttva, montanttttc)

dim_produit (id_produit, ugs, type, nom, categorie, en_stock, prix, url, owner, rating, interne_externe)
dim_client (pk_client, codeclient, nom, matricule_fiscale, codeville, type)
dim_fournisseur (pk_fournisseur, fournisseur, categorie, visitors, etat, url)
dim_localisation (id, pays, region, ville, codepostal)
dim_temp (pk_date, date, day, week, month, trimestre, semestre, yearr, monthname, dayname)
dim_type_vente (pk_type_vente, type_vente)
dim_methode_livraison (pk_methode_livraison, methode_livraison)
dim_mode_paiement (pk_modepaiement, modepaiement)
dim_motif (pf_motif, motif)

KPI definitions:
  CA Total           = SUM(fact_ventes.montant_ht)   ← this IS the CA Total (the main revenue metric)
  CA TTC             = SUM(fact_ventes.montant_ttc)  ← CA Total + taxes
  TVA                = SUM(fact_ventes.montant_tva)
  Nb Orders          = COUNT(fact_ventes.pk_vente)
  IMPORTANT: When user asks for "CA total" or "chiffre d'affaires", use montant_ht (labeled as ca_total).
             Always also return montant_ttc (labeled as ca_ttc) so the user sees both values.

Joins:
  fact_ventes JOIN dim_temp ON fk_date = pk_date
  fact_ventes JOIN dim_produit ON fk_produit = id_produit
  fact_ventes JOIN dim_client ON fk_client = pk_client
  fact_ventes JOIN dim_type_vente ON fk_type_vente = pk_type_vente
  fact_livraison JOIN dim_localisation ON fk_ville = id
  fact_reclamation JOIN dim_motif ON fk_motif = pf_motif

Use PostgreSQL syntax only.
"""

