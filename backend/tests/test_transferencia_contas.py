"""Transferir entre contas (Pix → Dinheiro): sai de uma, entra na outra, e não é ganho nem gasto."""


def _saldos(client):
    return {a["name"]: a["balance"] for a in client.get("/api/accounts").get_json()}


def test_transferir_tira_de_uma_e_poe_na_outra(client, make_account, summary):
    pix = make_account("Pix", initial=1_000)
    dinheiro = make_account("Dinheiro", initial=50)

    resposta = client.post("/api/transactions/transfer", json={
        "from_account_id": pix.id, "to_account_id": dinheiro.id, "amount": 100, "date": "2026-12-10",
    })
    assert resposta.status_code == 201, resposta.get_data(as_text=True)
    assert _saldos(client) == {"Pix": 900, "Dinheiro": 150}

    linhas = client.get("/api/transactions").get_json()["items"]
    assert {(l["account_name"], l["type"], l["amount"]) for l in linhas} == {("Pix", "expense", 100), ("Dinheiro", "income", 100)}
    assert all(l["transfer"] and l["description"] == "Transferência: Pix → Dinheiro" for l in linhas)

    mes = summary(month="2026-12")
    assert (mes["month_income"], mes["month_expense"], mes["total_balance"]) == (0, 0, 1_050), "não é ganho nem gasto"

    # Apagar uma ponta leva a outra: o dinheiro volta para onde estava.
    assert client.delete(f"/api/transactions/{linhas[0]['id']}").status_code in (200, 204)
    assert _saldos(client) == {"Pix": 1_000, "Dinheiro": 50}
    assert client.get("/api/transactions").get_json()["items"] == []


def test_transferencia_invalida(client, make_account):
    pix = make_account("Pix", initial=1_000)
    url = "/api/transactions/transfer"
    assert client.post(url, json={"from_account_id": pix.id, "to_account_id": pix.id, "amount": 10}).status_code == 400
    assert client.post(url, json={"from_account_id": pix.id, "to_account_id": 999, "amount": 10}).status_code == 400
    outra = make_account("Dinheiro")
    assert client.post(url, json={"from_account_id": pix.id, "to_account_id": outra.id, "amount": 0}).status_code == 400
    assert client.post(url, json={"from_account_id": pix.id, "to_account_id": outra.id, "amount": -5}).status_code == 400
    assert client.get("/api/transactions").get_json()["items"] == []
