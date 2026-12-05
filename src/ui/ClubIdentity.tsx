// The "Clube" section of the editor panel: names and club colors.
// It only changes the spec through the store actions.

import { MAX_NAME_LENGTH, useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import NameField from './NameField'

export default function ClubIdentity() {
  const meta = useStadiumStore((state) => state.spec.meta)
  const setStadiumName = useStadiumStore((state) => state.setStadiumName)
  const setClubName = useStadiumStore((state) => state.setClubName)
  const setClubColor = useStadiumStore((state) => state.setClubColor)

  return (
    <section className="panel-section panel-section--first">
      <h2 className="editor-panel__title">Clube</h2>
      <NameField
        key={`stadium:${meta.stadiumName}`}
        label="Nome do estádio"
        value={meta.stadiumName}
        maxLength={MAX_NAME_LENGTH}
        onCommit={setStadiumName}
      />
      <NameField
        key={`club:${meta.clubName}`}
        label="Nome do clube"
        value={meta.clubName}
        maxLength={MAX_NAME_LENGTH}
        onCommit={setClubName}
      />
      <ColorField label="Cor primária" value={meta.colors.primary} onChange={(c) => setClubColor('primary', c)} />
      <p className="slider-control__hint">Paredes de fora do estádio.</p>
      <ColorField label="Cor secundária" value={meta.colors.secondary} onChange={(c) => setClubColor('secondary', c)} />
      <p className="slider-control__hint">Mureta entre o campo e a primeira fileira.</p>
      <ColorField label="Cor das cadeiras" value={meta.colors.seat} onChange={(c) => setClubColor('seat', c)} />
      <p className="slider-control__hint">Cor padrão. Cada setor pode ter a sua em "Mais opções" do anel.</p>
    </section>
  )
}
