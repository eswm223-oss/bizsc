from app.db.database import get_db
from app.models.screening_group import ScreeningGroup
from app.repositories import (
    ScreeningGroupRepository,
    ScreeningResultRepository,
    ScreeningRuleRepository,
)
from app.schemas.screening import *
from app.services.screening.db.screening_group import ScreeningGroupService
from app.services.screening.db.screening_result import ScreeningResultService
from app.services.screening.db.screening_rule import ScreeningRuleService
from app.services.screening.services_rule import ServicesRule
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

group_service = ScreeningGroupService(ScreeningGroupRepository())
result_service = ScreeningResultService(ScreeningResultRepository())
rule_service = ScreeningRuleService(ScreeningRuleRepository())

router = APIRouter(
    prefix="/screening",
    tags=["screening"],
)


@router.get(
    "/group",
    response_model=GroupList,
)
def get_group(
    keyword: str | None = None,
    sort_by: str = "id",
    sort_order: str = "asc",
    page: int = 1,
    limit: int = 10,
    db: Session = Depends(get_db),
) -> GroupList:
    data, total = group_service.search(
        db,
        keyword=keyword,
        page=page,
        limit=limit,
    )
    return GroupList(
        data=[GroupData.model_validate(record) for record in data],
        total=total,
    )


@router.get(
    "/group/{group_id}",
    response_model=GroupData,
)
def get_group_by_id(
    group_id: int,
    db: Session = Depends(get_db),
) -> GroupData:
    data = group_service.get_by_id(db, group_id)
    return GroupData.model_validate(data)


@router.post(
    "/group/merge",
    response_model=GroupData,
    status_code=status.HTTP_201_CREATED,
)
def marge_group(
    name: str = Query(min_length=1, max_length=100),
    id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> GroupData:
    source = ScreeningGroup()
    if id is not None:
        source = group_service.get_by_id(db, id)
        if source is None:
            raise HTTPException(
                status_code=404,
                detail="管理データが見つかりません",
            )
    source.name = name

    response = group_service.merge(db, source)
    return GroupData.model_validate(response)


@router.delete(
    "/{group_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_group(
    group_id: int,
    db: Session = Depends(get_db),
):
    group_service.delete(db, group_id)
    return {"message": "削除しました"}


# ========= rule =========
@router.post(
    "/rule/create/{group_id}",
    response_model=dict[str, str],
    status_code=status.HTTP_201_CREATED,
)
def create_rule(
    group_id: int, rules: CreateRule, db: Session = Depends(get_db)
) -> dict[str, str]:
    service_rule = ServicesRule()
    try:
        service_rule.create_rule(db, group_id, rules)
    except ValueError as e:
        raise HTTPException(
            status_code=422,
            detail=str(e),
        )
    return {"message": "登録しました"}


@router.get(
    "/rule/get/{group_id}",
    response_model=RuleDict,
)
def get_rules_by_group(
    group_id: int,
    db: Session = Depends(get_db),
) -> RuleDict:
    service_rule = ServicesRule()
    result = service_rule.get_rules(db, group_id)
    return result
