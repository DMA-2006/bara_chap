/**
 * TableauMasque — les données d'un graphique en tableau, lu par les lecteurs d'écran et
 * invisible à l'écran (le graphique, lui, est un `role="img"` résumé en une phrase).
 *
 * Props : `titre: string` (la légende du tableau) ; `lignes: [libellé, valeur][]`.
 */
export function TableauMasque({ titre, lignes }: { titre: string; lignes: readonly (readonly [string, string])[] }) {
  return (
    <table className="sr-only">
      <caption>{titre}</caption>
      <tbody>
        {lignes.map(([libelle, valeur], i) => (
          <tr key={`${libelle}-${i}`}>
            <th scope="row">{libelle}</th>
            <td>{valeur}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
