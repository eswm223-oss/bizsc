from app.repositories import ScreeningRuleRepository
from app.schemas.screening import *
from app.screening.metric_registry import METRICS
from app.screening.params import *
from app.services.screening.db.screening_rule import ScreeningRuleService
from sqlalchemy.orm import Session

rule_service = ScreeningRuleService(ScreeningRuleRepository())


class ServicesRule:
    def create_rule(
        self,
        db: Session,
        group_id: int,
        params: CreateRule,
    ):
        # 検証
        if any(param.group_id != group_id for param in params.params):
            raise (ValueError("グループIDが一致しません"))
        if any(param.id is not None for param in params.params):
            raise ValueError("刷新登録時にIDは指定できません")
        # 刷新削除
        rule_service.delete_by_group(db, group_id)
        # 作成
        for param in params.params:
            rule_service.create_or_update(db, param)
        db.commit()

    def get_rules(
        self,
        db: Session,
        group_id: int,
    ) -> RuleDict:

        resList = rule_service.get_by_group(db, group_id)
        rule_dict: RuleDict = {}
        for rule in resList:
            ruleInfo = RuleData(
                id=rule.id,
                group_id=rule.group_id,
                metric_code=rule.metric_code,
                metric_name=METRICS[rule.metric_code].label,
                params=rule.params,
                points=rule.points,
                updated_at=rule.updated_at,
            )
            rule_dict[rule.metric_code] = ruleInfo

        return rule_dict
