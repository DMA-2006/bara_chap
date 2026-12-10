// Télécharge le contrat de l'API depuis un back qui tourne en développement
// (/openapi.json est coupé en production), puis l'écrit dans openapi/openapi.json.
// Usage : npm run api:pull [-- http://127.0.0.1:8001]
import { writeFile } from 'node:fs/promises'

const back = process.argv[2] ?? process.env.VITE_API_PROXY ?? 'http://127.0.0.1:8001'
const adresse = new URL('/openapi.json', back)

const reponse = await fetch(adresse)
if (!reponse.ok) {
  console.error(`Échec : ${adresse} a répondu ${reponse.status}. Le back tourne-t-il en mode dev ?`)
  process.exit(1)
}
const contrat = await reponse.json()
await writeFile(new URL('../openapi/openapi.json', import.meta.url), `${JSON.stringify(contrat, null, 1)}\n`)
console.log(`Contrat enregistré depuis ${adresse}. Lancer ensuite : npm run api:types`)
