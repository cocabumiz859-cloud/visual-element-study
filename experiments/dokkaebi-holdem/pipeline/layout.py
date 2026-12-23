"""씬 전체가 공유하는 치수. 단위 m, Blender 좌표(Z-up). 플레이어는 -Y(남쪽), 북쪽 +Y 를 바라본다.
glTF(Y-up) 로 나가면 (x, y, z) -> (x, z, -y) 가 된다."""
import math

FLOOR_Z = 0.0            # 마루 윗면
FLOOR_HALF = 2.55        # 마루 반폭
COL_XY = 2.20            # 기둥 중심 (±,±)
COL_R = 0.12
COL_TOP = 2.30           # 기둥 윗면 = 창방 아랫면 근처
LINTEL_Z = (2.22, 2.44)  # 창방 아래/위
EAVE_HALF = 3.55         # 처마 중앙 반폭
EAVE_CORNER = 3.85       # 추녀 끝 (x,y)
EAVE_Z = 2.62            # 처마 중앙 아랫면
EAVE_CORNER_Z = 2.98     # 추녀 끝 아랫면
ROOF_TOP_Z = 4.70        # 지붕 꼭대기(절병통 밑)
RAIL_XY = 2.42           # 난간 중심선 (북/동/서)
RAIL_TOP = 0.52
BASE_HALF = 3.05         # 기단 반폭
BASE_Z = (-0.75, -0.30)  # 기단 아래/위
GROUND_Z = -0.75
ICE_Z = -0.95
POND_C = (-3.9, -7.9)    # 연못 중심
POND_R = (3.6, 2.7)      # 연못 반지름(대략)

TABLE_N = 12             # 십이각반
TABLE_R = 0.84           # 외접원 반지름
TABLE_FLAT_ROT = math.radians(15)  # 변(면)이 플레이어(-Y)를 향하도록 꼭짓점을 15° 돌림
CLOTH_R = 0.655          # 비단(놀이판) 반지름
TABLE_Z = 0.360          # 비단 윗면
RIM_Z = 0.372            # 나전 테두리 윗면(가장 높은 곳)

SEAT_R = 1.40            # 도깨비 좌석 반지름
SEATS = {                # 각도: +X 기준 반시계(도)
    'yangban': 152.0,    # 서쪽(플레이어 왼쪽)
    'gaksi': 90.0,       # 북쪽(정면)
    'beom': 28.0,        # 동쪽(플레이어 오른쪽)
}
MASK_Z = 1.10            # 탈 중심 높이
SHOULDER_Z = 0.76

MAIN_LANTERN = (0.0, 0.10, 2.02)
EAVE_LANTERNS = [(-1.30, 2.36, 1.74), (1.30, 2.36, 1.74),
                 (-2.38, 1.05, 1.76), (2.38, 1.05, 1.76),
                 (-2.38, -1.05, 1.76), (2.38, -1.05, 1.76),
                 (-1.30, -2.36, 1.80), (1.30, -2.36, 1.80)]
STONE_LANTERN = (2.55, 8.2, GROUND_Z)
CANDLES = [(-0.72, 2.02), (0.78, 2.04)]

CAMS = {  # loc, target, vfov(deg), aspect
    'main':  ((0.0, -1.86, 1.24), (0.0, 0.55, 0.66), 45.0, 16/9),
    'title': ((-6.2, -12.6, 0.35), (-1.2, 0.0, 2.05), 34.0, 16/9),
    'port':  ((0.0, -3.0, 1.85), (0.0, 0.35, 0.66), 56.0, 9/19.5),
}
MOON_LIGHT_AZEL = (-20.0, 33.0)   # 달빛이 오는 방향 (방위: +Y 기준 시계방향, 고도)
MOON_VISIBLE_AZEL = (-11.0, 8.2)  # 메인 뷰에서 보이는 달의 위치


def azel(az, el):
    a, e = math.radians(az), math.radians(el)
    return (math.sin(a)*math.cos(e), math.cos(a)*math.cos(e), math.sin(e))


def seat_xy(name):
    a = math.radians(SEATS[name])
    return (SEAT_R*math.cos(a), SEAT_R*math.sin(a))
