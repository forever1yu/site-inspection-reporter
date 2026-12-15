"""Generate independently authored synthetic examples; no real project data."""
from pathlib import Path
import csv
import json

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ['record_id', 'captured_at', 'branch_name', 'branch_status', 'site_name',
          'site_status', 'issue_type', 'ai_confidence', 'manual_review',
          'primary_owner', 'backup_owner', 'camera_id', 'snapshot_desc']
rows = []

def add(**changes):
    number = len(rows) + 1
    row = dict(zip(FIELDS, [
        f'SAMPLE-{number:03d}', '2025-01-06 09:00:00', '示例一分部', '正常营业',
        f'模拟施工区-{number:02d}', '在建', '地面杂乱', 0.93, '已确认',
        '示例负责人甲', '示例负责人乙', f'SAMPLE-CAMERA-{number:02d}',
        '模拟记录：包装物未归集，供功能测试使用。'
    ]))
    row.update(changes)
    rows.append(row)
    return row

base = add(issue_type='水电隐蔽不合格', site_name='模拟管线施工区',
           camera_id='SAMPLE-PIPE', snapshot_desc='模拟记录：管线交叉部位缺少保护。')
add(**{**base, 'record_id': 'SAMPLE-002', 'captured_at': '2025-01-06 09:04:00'})
add(**{**base, 'record_id': 'SAMPLE-003', 'captured_at': '2025-01-08 09:00:00'})
add(issue_type='现场抽烟', primary_owner='', snapshot_desc='模拟记录：作业区域出现吸烟行为。')
add(issue_type='未戴安全帽', ai_confidence=0.8, manual_review='未复核',
    snapshot_desc='模拟记录：入场人员疑似未佩戴安全帽。')
add()
add(issue_type='摄像头离线', primary_owner='', backup_owner='',
    snapshot_desc='模拟记录：监控通道离线，待核查设备。')
add(issue_type='现场抽烟', ai_confidence=0.63, manual_review='未复核',
    snapshot_desc='模拟记录：画面模糊，需人工判断。')
add(issue_type='现场抽烟', ai_confidence=0.99, manual_review='AI误判',
    snapshot_desc='模拟记录：人工复核后排除。')
add(branch_name='示例已关闭分部', branch_status='已闭店')
add(site_status='已竣工')
add(site_status='已停工')
add(issue_type='未戴安全帽', ai_confidence=0.12,
    snapshot_desc='模拟记录：低置信度结果已由人工确认。')
add(issue_type='摄像头离线', ai_confidence=0.79, manual_review='未复核',
    snapshot_desc='模拟记录：离线状态尚待人工核实。')
add(issue_type='水电隐蔽不合格', branch_name='示例二分部',
    snapshot_desc='模拟记录：隐蔽施工资料待补齐。')
add(**{**base, 'record_id': 'SAMPLE-016', 'captured_at': '2025-01-06 09:11:00'})
add(primary_owner='示例旧负责人（已离职）', backup_owner='示例接任负责人')
add(manual_review='AI误判', snapshot_desc='模拟记录：人工确认材料堆放符合现场安排。')
add(branch_name='示例二分部')
add(issue_type='现场抽烟', branch_name='示例二分部', manual_review='未复核',
    snapshot_desc='模拟记录：高置信度吸烟告警，仍需现场处置。')

directory = ROOT / 'examples'
directory.mkdir(exist_ok=True)
(directory / 'site_inspections.json').write_text(
    json.dumps(rows, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
with (directory / 'site_inspections.csv').open('w', encoding='utf-8-sig', newline='') as stream:
    writer = csv.DictWriter(stream, fieldnames=FIELDS)
    writer.writeheader()
    writer.writerows(rows)
print(f'Generated {len(rows)} synthetic rows')
