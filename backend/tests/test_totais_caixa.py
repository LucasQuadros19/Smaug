"""Resumo do Caixa: Entradas, Saídas e Transferências somam o filtro inteiro, não só a página."""


def test_transferencias_somam_o_filtro_todo(client, make_account, make_position):
    conta = make_account(initial=10_000)
    obra = make_position()
    novo = lambda **t: client.post("/api/transactions", json={"account_id": conta.id, "date": "2026-11-01", **t})
    novo(description="Aporte", amount=1_000, type="expense", playlist_id=obra.id)
    novo(description="Voltou", amount=600, type="income", playlist_id=obra.id)
    for i in range(3):
        novo(description=f"Mercado {i}", amount=10, type="expense")

    pagina = client.get("/api/transactions?per_page=1").get_json()
    assert len(pagina["items"]) == 1
    assert pagina["totals"] == {"income": 600, "expense": 1_030, "transfers": -400}

    so_caixa = client.get("/api/transactions?scope=cash").get_json()["totals"]
    assert so_caixa == {"income": 0, "expense": 30, "transfers": 0}
