from app.repositories import (
    ScreeningRuleRepository,
)
from app.schemas.screening import CreateRule
from app.screening.params import *
from app.services.screening.db.screening_rule import ScreeningRuleService
from sqlalchemy.orm import Session

rule_service = ScreeningRuleService(ScreeningRuleRepository())


class ServicesRule:
    def create_rule(
        self,
        db: Session,
        gourp_id: int,
        prams: CreateRule,
    ) -> str:

        # 刷新削除
        rule_service.delete_by_group(db, gourp_id)

        # 作成
        for param in prams.params:
            rule_service.create_or_update(db, param)

        return "0"
