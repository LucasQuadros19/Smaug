"""A parte dos sócios só passa pela sua conta: não é receita sua, e o repasse não é gasto seu."""


def _juros(client, conta, loan_id, settled):
    response = client.post(
        f"/api/loans/{loan_id}/repayments",
        json={
            "date": "2026-03-10", "account_id": conta.id, "partners_settled": settled,
            "parts": [{"kind": "interest", "amount": 4_000, "my_share": 2_000, "partners_share": 2_000}],
        },
    )
    assert response.status_code == 201, response.get_data(as_text=True)
    return response.get_json()


def test_juros_com_socio_contam_so_a_sua_parte(client, loan_setup, summary):
    conta, _, loan_id = loan_setup
    _juros(client, conta, loan_id, settled=True)

    data = summary(month="2026-03")
    assert (data["month_income"], data["month_expense"], data["month_savings"]) == (2_000, 0, 2_000)
    assert data["expenses_by_category"] == [], "o repasse não vira categoria de gasto"
    assert data["total_balance"] == 2_000, "na conta ficou só a sua parte"

    analytics = client.get("/api/transactions/analytics?granularity=month&ref=2026-03-15").get_json()
    marco = next(p for p in analytics["periods"] if p["period"] == "2026-03")
    assert (marco["income"], marco["expense"]) == (2_000, 0)
    assert analytics["categories"] == [] and analytics["top_descriptions"] == []

    serie = next(p for p in summary(month="2026-03")["cashflow_series"] if p["period"] == "2026-03")
    assert (serie["income"], serie["expense"]) == (2_000, 0)


def test_repasse_pendente_e_depois_feito_nao_muda_a_receita(client, loan_setup, summary):
    conta, _, loan_id = loan_setup
    loan = _juros(client, conta, loan_id, settled=False)
    assert summary(month="2026-03")["month_income"] == 2_000

    client.post(f"/api/loans/{loan_id}/repayments/{loan['repayments'][0]['id']}/settle-partners", json={})
    data = summary(month="2026-03")
    assert (data["month_income"], data["month_expense"]) == (2_000, 0)


def test_lancamento_comum_continua_igual(client, make_account, summary):
    conta = make_account()
    client.post("/api/transactions", json={"description": "Salário", "account_id": conta.id, "amount": 5_000,
                                           "type": "income", "date": "2026-03-05"})
    client.post("/api/transactions", json={"description": "Mercado", "account_id": conta.id, "amount": 300,
                                           "type": "expense", "date": "2026-03-06"})
    data = summary(month="2026-03")
    assert (data["month_income"], data["month_expense"]) == (5_000, 300)
