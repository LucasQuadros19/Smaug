"""Conta em outra moeda é dinheiro: gasta em dólar, troca de moeda, e os relatórios contam em reais. Sem internet."""

import pytest

from app.models.transaction import Transaction
from app.services import rates


@pytest.fixture
def cotacao(monkeypatch, tmp_path, app):
    """Dólar a R$ 5 e euro a R$ 6, fixos."""
    monkeypatch.setattr(rates, "_fetch", lambda: {"USD": {"rate": "5", "updated_at": "agora"}, "EUR": {"rate": "6", "updated_at": "agora"}})
    monkeypatch.setattr(rates, "_cache", {"at": float("-inf"), "rates": {}})
    app.instance_path = str(tmp_path)


def _conta(client, nome, moeda="BRL", inicial=0):
    resposta = client.post("/api/accounts", json={"name": nome, "type": "checking", "currency": moeda, "initial_balance": inicial})
    assert resposta.status_code == 201, resposta.get_data(as_text=True)
    return resposta.get_json()


def _contas(client):
    return {a["name"]: a for a in client.get("/api/accounts").get_json()}


def test_gasto_em_dolar_sai_em_dolar_e_conta_em_reais(client, cotacao, summary):
    dolar = _conta(client, "Dólar", "USD", 100)
    resposta = client.post("/api/transactions", json={
        "description": "Amazon", "account_id": dolar["id"], "amount": 20, "type": "expense", "date": "2026-12-10",
    })
    assert resposta.status_code == 201, resposta.get_data(as_text=True)
    linha = resposta.get_json()
    assert (linha["amount"], linha["currency"], linha["amount_brl"]) == (20, "USD", 100)

    conta = _contas(client)["Dólar"]
    assert (conta["currency"], conta["balance"], conta["balance_brl"]) == ("USD", 80, 400)

    mes = summary(month="2026-12")
    assert mes["month_expense"] == 100, "US$ 20 a R$ 5"
    assert mes["total_balance"] == 400
    saldo = next(a for a in mes["accounts_balance"] if a["name"] == "Dólar")
    assert (saldo["native_balance"], saldo["balance"], saldo["currency"]) == (80, 400, "USD")
    analises = client.get("/api/transactions/analytics?granularity=month&ref=2026-12-10&month_start=1").get_json()
    assert next(p for p in analises["periods"] if p["period"] == "2026-12")["expense"] == 100
    assert client.get("/api/transactions").get_json()["totals"]["expense"] == 100, "Caixa soma em reais"


def test_a_cotacao_fica_a_do_dia_do_lancamento(client, cotacao, monkeypatch, summary):
    dolar = _conta(client, "Dólar", "USD", 100)
    client.post("/api/transactions", json={"description": "Hotel", "account_id": dolar["id"], "amount": 10, "type": "expense", "date": "2026-12-10"})
    # O dólar sobe: o gasto de antes continua valendo o que valia; o saldo vale a cotação nova.
    monkeypatch.setattr(rates, "_fetch", lambda: {"USD": {"rate": "6", "updated_at": "depois"}})
    monkeypatch.setattr(rates, "_cache", {"at": float("-inf"), "rates": {}})
    mes = summary(month="2026-12")
    assert mes["month_expense"] == 50
    assert mes["total_balance"] == 540


def test_comprar_dolar_com_reais_e_trocar_por_euro(client, cotacao, summary):
    pix = _conta(client, "Pix", inicial=1_000)
    dolar = _conta(client, "Dólar", "USD")
    euro = _conta(client, "Euro", "EUR")

    resposta = client.post("/api/transactions/transfer", json={
        "from_account_id": pix["id"], "to_account_id": dolar["id"], "amount": 580, "received": 100, "date": "2026-12-10",
    })
    assert resposta.status_code == 201, resposta.get_data(as_text=True)
    assert resposta.get_json()["description"] == "Câmbio Pix → Dólar: USD 100,00 a R$ 5,80 cada (cotação do dia R$ 5,00) · total R$ 580,00"
    contas = _contas(client)
    assert (contas["Pix"]["balance"], contas["Dólar"]["balance"]) == (420, 100)

    resposta = client.post("/api/transactions/transfer", json={
        "from_account_id": dolar["id"], "to_account_id": euro["id"], "amount": 60, "received": 50, "date": "2026-12-11",
    })
    assert resposta.status_code == 201, resposta.get_data(as_text=True)
    contas = _contas(client)
    assert (contas["Dólar"]["balance"], contas["Euro"]["balance"], contas["Euro"]["balance_brl"]) == (40, 50, 300)

    mes = summary(month="2026-12")
    assert (mes["month_income"], mes["month_expense"]) == (0, 0), "trocar de moeda não é ganho nem gasto"
    # 420 + US$ 40 × 5 + € 50 × 6
    assert mes["total_balance"] == 920

    # Apagar uma ponta desfaz a troca inteira.
    linha = next(l for l in client.get("/api/transactions").get_json()["items"] if l["account_name"] == "Euro")
    assert client.delete(f"/api/transactions/{linha['id']}").status_code in (200, 204)
    contas = _contas(client)
    assert (contas["Dólar"]["balance"], contas["Euro"]["balance"]) == (100, 0)


def test_trocar_de_moeda_pede_quanto_entrou(client, cotacao):
    pix = _conta(client, "Pix", inicial=1_000)
    dolar = _conta(client, "Dólar", "USD")
    resposta = client.post("/api/transactions/transfer", json={"from_account_id": pix["id"], "to_account_id": dolar["id"], "amount": 580})
    assert resposta.status_code == 400
    assert client.get("/api/transactions").get_json()["items"] == []


def test_mudar_o_lancamento_de_conta_acerta_a_cotacao(client, cotacao, db):
    pix = _conta(client, "Pix", inicial=1_000)
    dolar = _conta(client, "Dólar", "USD", 100)
    linha = client.post("/api/transactions", json={
        "description": "Café", "account_id": dolar["id"], "amount": 5, "type": "expense", "date": "2026-12-10",
    }).get_json()
    assert client.put(f"/api/transactions/{linha['id']}", json={"account_id": pix["id"]}).status_code == 200
    assert db.session.get(Transaction, linha["id"]).rate is None, "em reais, sem cotação"
    assert client.put(f"/api/transactions/{linha['id']}", json={"account_id": dolar["id"]}).status_code == 200
    assert db.session.get(Transaction, linha["id"]).rate == 5


def test_conta_em_moeda_fica_fora_do_que_e_em_reais(client, cotacao):
    dolar = _conta(client, "Dólar", "USD", 100)
    recorrente = {"description": "Netflix", "account_id": dolar["id"], "amount": 10, "type": "expense",
                  "frequency": "monthly", "next_due_date": "2027-01-01"}
    resposta = client.post("/api/recurring", json=recorrente)
    assert resposta.status_code == 400 and "só conta em reais" in resposta.get_json()["error"]
    resposta = client.post("/api/loans", json={
        "borrower": "Ana", "amount": 100, "start_date": "2026-12-01", "status": "active",
        "participants": [{"name": "Eu", "contributed": 100, "is_me": True}],
        "outflow": {"account_id": dolar["id"], "amount": 100},
    })
    assert resposta.status_code == 400


def test_moeda_da_conta(client, cotacao):
    assert client.post("/api/accounts", json={"name": "X", "currency": "XYZ"}).status_code == 400
    dolar = _conta(client, "Dólar", "USD")
    # Sem lançamento ainda dá para trocar; com lançamento, não (mudaria o valor de todos).
    assert client.put(f"/api/accounts/{dolar['id']}", json={"currency": "EUR"}).status_code == 200
    client.post("/api/transactions", json={"description": "x", "account_id": dolar["id"], "amount": 1, "type": "expense", "date": "2026-12-10"})
    resposta = client.put(f"/api/accounts/{dolar['id']}", json={"currency": "USD"})
    assert resposta.status_code == 400 and "conta nova" in resposta.get_json()["error"]


def test_registro_de_patrimonio_guarda_a_conta_em_reais_e_na_moeda(client, cotacao):
    dolar = _conta(client, "Dólar", "USD", 100)
    agora = client.get("/api/snapshots/current").get_json()
    assert agora["cash"][str(dolar["id"])] == 500


def test_quem_chega_durante_a_primeira_busca_espera_a_cotacao(monkeypatch, tmp_path, app):
    """Várias telas pedindo ao mesmo tempo logo que o servidor sobe: nenhuma pode ver o dólar valendo zero."""
    import threading
    import time

    def lento():
        time.sleep(0.2)
        return {"USD": {"rate": "5", "updated_at": "agora"}}

    monkeypatch.setattr(rates, "_fetch", lento)
    monkeypatch.setattr(rates, "_cache", {"at": float("-inf"), "rates": {}})
    app.instance_path = str(tmp_path)
    vistos = []

    def ler():
        with app.app_context():
            vistos.append(rates.rate("USD"))

    threads = [threading.Thread(target=ler) for _ in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert vistos == [5] * 5
