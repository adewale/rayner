# Comment les parts changent-elles l’impôt d’un couple ?

- **Reader:** a French taxpayer, or someone filling in a déclaration for a married or PACS couple, who knows the household has "parts" and that children lower the tax, but not why dividing the income and multiplying the tax back changes anything.
- **Answer:** Diviser change l’impôt parce que le barème est progressif : chaque part repart du bas du barème, donc moins d’euros atteignent les tranches les plus taxées que sur le revenu entier
- **Changed condition:** the number of children and the income. At 65 673,88 € the plafond takes back part of the advantage with one child but not with two or three; at 150 000 € it binds for one, two and three children; at 30 000 € it never binds and the tax falls to zero whatever the number of children, through the décote with none or one child and through the barème itself with two or three.
- **Reader's own work:** À revenu constant, comparez le barème progressif et un taux unique. Isolez le gain dû aux enfants, puis calculez ce qui en reste après plafonnement.
- **Checked against:** openfisca-france 176.1.3 (commit 5cc6563): its three LexImpact 2024 test vectors for married or PACS couples, reproduced to the cent and the euro, and OpenFisca's own answers (parts, ir_brut, ir_ss_qf, ir_plaf_qf, décote, ip_net, taux marginal) for thirteen households, each child count at the three offered incomes plus one LexImpact case, for revenus 2024 and 2025, to the cent; all in `model.test.ts`. `answers.ts` computes the answer and check answers from the model.
- **Grounding:** recorded: openfisca-france 176.1.3 et ses vecteurs de test LexImpact 2024
- **Leaves out:** réductions and crédits d'impôt; the 61 € threshold below which the tax is not collected; single, widowed or invalid taxpayers and children not fully in the couple's care; it is not a complete tax calculation for any household. Rules for years other than revenus 2024, and 2025 in the detail step.

## Check yourself

1. Si l’impôt prenait 11 % de chaque euro, sans tranches, un enfant de plus changerait-il l’impôt du couple à 65 673,88 € ? Pourquoi ?
   Non : 11 % × (65 673,88 € ÷ 2,5) × 2,5 = 11 % × 65 673,88 € = 7 224,13 €, quel que soit le nombre de parts. Diviser ne change l’impôt que parce que le taux monte avec le revenu : avec un seul taux, aucune part ne fait redescendre d’euros vers un taux plus bas.
2. Avec un enfant, l’avantage de la demi-part reste sous le plafond de 1 791 € à 30 000 € mais le dépasse à 65 673,88 €. Pourquoi grandit-il avec le revenu, alors que le plafond reste fixe ?
   La demi-part retire des euros du haut du quotient. À 30 000 €, ces euros étaient taxés à 11 %, et l’avantage vaut 632,34 €. À 65 673,88 €, le quotient sans enfant, 32 836,94 €, atteint la tranche à 30 % ; la demi-part le ramène à 26 269,55 €, dans la tranche à 11 %, et l’avantage vaut 1 970,67 €. Le plafond reprend donc 179,67 € ici, et 1 626,26 € à 150 000 €.
3. À 30 000 € sans enfant, le barème donne 770,66 € d’impôt, et le couple ne paie rien. Quelle étape annule cet impôt, et l’annulerait-elle s’il valait 4 000 € ?
   La décote : 1 470 € − 45,25 % × 770,66 € = 1 121 €, plus que l’impôt, qui tombe à 0. Pour 4 000 €, elle vaudrait 1 470 € − 1 810 €, moins que zéro : elle ne retire plus rien dès 3 248 € d’impôt.

## Why this explainer

Les deux barres représentent le même revenu. Seules les limites entre les tranches se déplacent. Au taux unique, les parts disparaissent du calcul. Le cas LexImpact de départ montre ensuite le plafond sans changer de foyer.

Les trois revenus distinguent le rôle de la décote et celui du plafond. Garder la comparaison avec 2025 en détail pour isoler le changement de règles.
