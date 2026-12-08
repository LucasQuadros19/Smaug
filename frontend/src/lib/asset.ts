import type { Playlist } from "../types"

/**
 * Quanto ainda está parado neste ativo/playlist: o que já era seu
 * (opening_value) + o que saiu do caixa para cá − o que já voltou.
 * Se o retorno passou do aportado, a diferença vira lucro realizado.
 */
export function getAssetOutstanding(playlist: Playlist) {
  const opening = playlist.opening_value ?? 0
  // Em valor declarado (veículo, imóvel) os lançamentos são custos: o valor é
  // só o que foi declarado. Abastecer não deixa a moto mais cara.
  const calculado =
    isDeclaredValue(playlist)
      ? opening
      : opening + (playlist.total_out ?? 0) - (playlist.total_in ?? 0)
  const outstanding = playlist.outstanding ?? calculado

  // Negativo tem dois significados diferentes: uma posição declarada negativa
  // é passivo (dívida); uma que ficou negativa porque voltou mais do que saiu
  // é lucro já realizado.
  // Tipo dívida é passivo mesmo depois de paga (valor declarado 0): aumentar de novo fica negativo.
  const isLiability = opening < 0 || playlist.asset_type === "debt"
  const isProfit = !isLiability && outstanding < 0

  return {
    outstanding,
    isLiability,
    isProfit,
    profit: isProfit ? Math.abs(outstanding) : 0,
  }
}

/** Soma só os passivos (dívidas declaradas), como número negativo. */
export function sumLiabilities(playlists: Playlist[]): number {
  return playlists.reduce((sum, p) => {
    const { outstanding, isLiability } = getAssetOutstanding(p)
    return sum + (isLiability ? outstanding : 0)
  }, 0)
}

/** Quanto a posição vale agora em reais: o mesmo número do patrimônio. Lucro
 *  já realizado (voltou mais do que foi) não fica parado aqui, então vale zero. */
export function currentValue(playlist: Playlist): number {
  const { outstanding, isLiability } = getAssetOutstanding(playlist)
  return isLiability ? outstanding : Math.max(outstanding, 0)
}

/** O mesmo, na moeda da posição (US$, BTC). */
export function currentNativeValue(playlist: Playlist): number {
  return playlist.rate ? currentValue(playlist) / playlist.rate : playlist.native_value
}

/** Total aportado: o que já era seu mais o que saiu do caixa para cá. */
export function getTotalInvested(playlist: Playlist): number {
  // Ligada a outra tela: o aplicado é o valor de lá; os lançamentos só mostram o dinheiro passando.
  if (playlist.auto_source) return playlist.outstanding ?? 0
  if (isDeclaredValue(playlist)) return playlist.opening_value ?? 0
  return (playlist.opening_value ?? 0) + (playlist.total_out ?? 0)
}

/** Valor declarado por você (FIPE, avaliação) em vez de somado dos lançamentos. */
export function isDeclaredValue(playlist: Playlist): boolean {
  return playlist.value_mode === "declarado"
}
