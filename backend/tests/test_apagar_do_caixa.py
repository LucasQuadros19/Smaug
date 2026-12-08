"""Apagar pelo Caixa uma linha que veio de Empréstimos desfaz o que a criou, sem deixar o caixa descasado."""

from app.models.loan import LoanRepayment


def _emprestimo(client, **extra):
    return client.post(
        "/api/loans",
        json={
            "borrower": "Pedro",
            "amount": 10_000,
            "start_date": "2026-01-10",
            "due_date": "2026-02-10",
            "months": 3,
            "participants": [{"name": "Eu", "contributed": 10_000, "gain": 1_000, "is_me": True}],
            **extra,
        },
    ).get_json()


def _receber(client, loan, conta, parts, data="2026-02-10", **extra):
    response = client.post(
        f"/api/loans/{loan['id']}/repayments",
        json={"date": data, "account_id": conta.id, "parts": parts, **extra},
    )
    assert response.status_code == 201, response.get_data(as_text=True)
    return response.get_json()


def _linhas(client):
    return client.get("/api/transactions").get_json()["items"]


def test_apagar_juros_pelo_caixa_volta_o_emprestimo(client, make_account, summary):
    conta = make_account()
    loan = _emprestimo(client)
    antes = {k: loan[k] for k in ("due_date", "months", "months_charged", "status")}
    _receber(client, loan, conta, [{"kind": "interest", "amount": 1_000}], next_due_date="2026-03-10")
    assert summary(month="2026-02")["month_income"] == 1_000

    linha = _linhas(client)[0]
    assert "Desfaz esse recebimento" in linha["origin"]["undo"]
    assert client.delete(f"/api/transactions/{linha['id']}").status_code == 204

    loan = client.get("/api/loans").get_json()[0]
    assert {k: loan[k] for k in antes} == antes
    assert loan["events"] == [] and loan["repayments"] == []
    assert _linhas(client) == []
    assert summary(month="2026-02")["month_income"] == 0
    assert summary()["total_balance"] == 0


def test_recebimento_com_varias_partes_sai_inteiro(client, make_account, make_position, summary):
    conta = make_account()
    make_position(name="empréstimo", opening=0, auto_source="loans")
    loan = _emprestimo(client)
    _receber(client, loan, conta, [{"kind": "interest", "amount": 1_000}, {"kind": "principal", "amount": 10_000}])
    assert client.get("/api/loans").get_json()[0]["status"] == "paid"
    assert len(_linhas(client)) == 2

    juros = next(t for t in _linhas(client) if t["description"].startswith("Juros"))
    assert client.delete(f"/api/transactions/{juros['id']}").status_code == 204

    loan = client.get("/api/loans").get_json()[0]
    assert loan["status"] == "active" and loan["my_outstanding"] == 10_000
    assert _linhas(client) == [] and summary()["total_balance"] == 0


def test_so_apaga_o_recebimento_mais_recente(client, make_account):
    conta = make_account()
    loan = _emprestimo(client)
    _receber(client, loan, conta, [{"kind": "interest", "amount": 1_000}], next_due_date="2026-03-10")
    _receber(client, loan, conta, [{"kind": "interest", "amount": 1_000}], data="2026-03-10", next_due_date="2026-04-10")
    primeiro, segundo = sorted(_linhas(client), key=lambda t: t["date"])

    resposta = client.delete(f"/api/transactions/{primeiro['id']}")
    assert resposta.status_code == 400 and "não é o último passo" in resposta.get_json()["error"]
    assert len(_linhas(client)) == 2 and len(client.get("/api/loans").get_json()[0]["events"]) == 2

    assert client.delete(f"/api/transactions/{segundo['id']}").status_code == 204
    assert client.delete(f"/api/transactions/{primeiro['id']}").status_code == 204
    loan = client.get("/api/loans").get_json()[0]
    assert loan["due_date"] == "2026-02-10" and loan["months_charged"] == 0 and _linhas(client) == []


def test_apagar_o_repasse_deixa_ele_pendente(client, loan_setup, summary):
    conta, _, loan_id = loan_setup
    loan = client.post(
        f"/api/loans/{loan_id}/repayments",
        json={"date": "2026-03-10", "amount": 20_000, "my_share": 10_000, "partners_share": 10_000, "account_id": conta.id},
    ).get_json()
    repayment_id = loan["repayments"][0]["id"]
    client.post(f"/api/loans/{loan_id}/repayments/{repayment_id}/settle-partners", json={})
    assert summary()["total_balance"] == 10_000

    repasse = next(t for t in _linhas(client) if t["description"].startswith("Repasse"))
    assert "pendente" in repasse["origin"]["undo"]
    assert client.delete(f"/api/transactions/{repasse['id']}").status_code == 204

    assert summary()["total_balance"] == 20_000 and summary()["owed_to_partners"] == 10_000
    assert LoanRepayment.query.get(repayment_id).partners_settled is False
    assert len(_linhas(client)) == 1, "o recebimento continua"
    assert client.post(f"/api/loans/{loan_id}/repayments/{repayment_id}/settle-partners", json={}).status_code == 200


def test_linha_comum_continua_saindo_sozinha(client, make_account, summary):
    conta = make_account(initial=100)
    tx = client.post("/api/transactions", json={
        "description": "Errado", "account_id": conta.id, "amount": 30, "type": "expense", "date": "2026-10-01",
    }).get_json()
    assert tx.get("origin") is None
    assert client.delete(f"/api/transactions/{tx['id']}").status_code == 204
    assert summary()["total_balance"] == 100
    assert client.delete(f"/api/transactions/{tx['id']}").status_code == 404


def test_repasse_feito_por_fora_so_marca_sem_mexer_no_caixa(client, loan_setup, summary):
    conta, _, loan_id = loan_setup
    loan = client.post(
        f"/api/loans/{loan_id}/repayments",
        json={"date": "2026-03-10", "amount": 2_000, "my_share": 1_000, "partners_share": 1_000, "account_id": conta.id},
    ).get_json()
    repayment_id = loan["repayments"][0]["id"]
    antes = summary()
    assert antes["owed_to_partners"] == 1_000

    resposta = client.post(f"/api/loans/{loan_id}/repayments/{repayment_id}/settle-partners", json={"outside": True})
    assert resposta.status_code == 200
    depois = summary()
    assert depois["owed_to_partners"] == 0
    assert depois["total_balance"] == antes["total_balance"], "o saldo da conta não muda"
    assert depois["net_worth"] == antes["net_worth"] + 1_000
    assert len(_linhas(client)) == 1, "só o recebimento, nenhum repasse lançado"
    assert client.post(f"/api/loans/{loan_id}/repayments/{repayment_id}/settle-partners", json={"outside": True}).status_code == 400
