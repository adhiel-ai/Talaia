# Talaia

App d'estudi per a la subprova de coneixements dels Mossos d'Esquadra. És un sol fitxer, `index.html`, que GitHub Pages publica tal qual; l'iPhone l'instal·la com a app i s'actualitza sol.

## Què hi ha

| Fitxer | Per a què serveix |
| --- | --- |
| `index.html` | L'app sencera: codi, estils i dades (preguntes `Tc`, targetes `Fc`, proves oficials, Estatut, material de suport) |
| `sw.js` | Funcionament fora de línia: amb xarxa comprova si hi ha versió nova; sense xarxa obre l'última guardada |
| `manifest.webmanifest`, `icons/` | Instal·lació com a app |
| `tools/` | Eina del banc de preguntes (afegir, corregir, detectar duplicats). Vegeu `tools/README.md` |
| `tests/` | Proves automàtiques |

## Com està organitzat `index.html`

1. Capçalera i estils: capa `tl-v2` (tema pergamí i nit) i capa `tl-v4` (sistema de disseny: fitxes de color, tipografia, espais, mida tàctil, tauleta i escriptori).
2. Nucli d'estudi: repàs espaiat (Leitner), barreja d'opcions, còpia de seguretat i desat segur (`TlSRS`, `TlBackup`, `TlStore`).
3. L'app (React, empaquetada). La part final és llegible i editable: Test, Simulacre, Repàs, Proves oficials, Dificultats.
4. Mòduls independents: Examen per veu, Estatut, Material de suport, traducció CA → ES, paraules clau, accessibilitat i teclat (`v4`).

## Nota per aprovar

Es tria a 90, 80, 70, 60 o 50% (per defecte 90%) i es desa a `talaia:thr`. S'aplica al Simulacre, a les Proves oficials, a l'Examen per veu i a la prova de l'Estatut, i a la ratxa d'aprovats seguits (compta els simulacres amb un percentatge igual o superior a la nota triada).

## Dades de l'usuari

Tot el progrés es desa al `localStorage` del dispositiu amb claus `talaia:*`. No s'envia enlloc. Es pot exportar i importar des de «Repàs». Un simulacre o una prova oficial a mig fer es desa a `talaia:run:*` i es pot reprendre.

## Dreceres amb teclat (Mac)

- `A`–`D` o `1`–`4`: tria l'opció
- `Retorn`: mostra les opcions o passa a la pregunta següent
- `←` `→`: pregunta anterior o següent en un examen
- `Esc`: tanca l'Estatut, l'Examen per veu o el Material de suport

## Proves

```
node --test tests/data.test.js     # sense dependències: banc, sintaxi, repàs espaiat, còpia de seguretat
node tests/e2e.js                  # opcional, amb Playwright: fluxos reals a 390, 768 i 1280 px
```

Per obrir l'app en local: `python3 -m http.server 8000` i ves a `http://localhost:8000/`.

## Publicar

```
node --test tests/data.test.js && git add -A && git commit -m "..." && git push
```
