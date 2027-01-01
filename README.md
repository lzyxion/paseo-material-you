# Material You for Paseo

월페이퍼에서 색을 뽑아 Paseo 테마로 적용하는 플러그인입니다. Google Material 3의 **Dynamic Color**(Material You) 방식을 씁니다.

[English](OVERVIEW.md)

![다크 모드의 대화 화면. 오른쪽에는 캐릭터와 고양이가 볼을 맞대고 있습니다.](assets/workspace.png)

![벚꽃 배경의 라이트 모드에서 아이콘 막대와 두 칸으로 나눈 작업 화면](assets/light.png)

| 월페이퍼와 색상 설정 | 작업 화면 위에 뜨는 설정 창 |
| --- | --- |
| ![Material You에서 월페이퍼와 색상, 배경 효과를 고르는 화면](assets/theme.png) | ![Paseo 설정 창에서 Material You를 선택한 모습](assets/settings.png) |

- **동적 색상**: 월페이퍼의 대표색 하나로 라이트와 다크 팔레트를 만듭니다.
- **월페이퍼**: 이미지를 등록하거나 랜덤으로 받아 배경에 깔고, 정한 시간마다 자동으로 바꿉니다.
- **Material 3 모양**: 단추, 메뉴, 대화창, 입력창 등을 Material 3의 색과 모양으로 그립니다.
- **타일 배치**: 분할 칸을 간격으로 띄우고, 사이드바와 제목 줄이 작업 영역을 둥글게 감쌉니다.
- **아이콘 막대**: 사이드바를 접으면 프로젝트 아이콘만 남습니다. 고리는 진행 중, 점은 답변 대기(주황), 실패(빨강), 새 소식(초록)입니다.
- **영어와 한국어**: 플러그인 화면은 Paseo의 언어를 따릅니다.
- **창으로 뜨는 화면**: 설정, 플러그인, 예약이 작업 화면 위에 창으로 뜹니다. 바깥을 누르거나 Esc로 닫습니다.

## 설치

Paseo 0.23.0 이상이 필요합니다.

```bash
npm install
paseo plugin install /absolute/path/to/paseo-material-you
```

설치한 뒤 **설정 → 모양**에서 **Material You**를 고릅니다.

## 사용

사이드바 위쪽의 **Material You**에서 월페이퍼, 밝기, 배경을 바꿉니다. 나머지는 그 창의 **자세한 설정**에 있습니다.

| 설정 | 설명 |
| --- | --- |
| 자동으로 바꾸기 | 10분에서 하루 간격. 등록한 이미지를 돌려 쓰거나 랜덤으로 받습니다 |
| 색 원본 | 월페이퍼에서 뽑기, 직접 고른 색, 테마 파일(TOML). 색을 직접 골라도 배경에는 월페이퍼가 나옵니다 |
| 패널 불투명도, 어둡게, 흐리게 | 배경 사진이 비치는 정도 |
| 타일 간격, 사이드바 모양, 접으면 아이콘만 남기기 | 화면 배치 |
| 고급: 랜덤 이미지 주소 | JPEG나 PNG, 또는 이미지 주소가 든 JSON을 주는 주소. 비우면 [konachan.net](https://konachan.net)의 전체 이용가 이미지를 받습니다 |

직접 정한 주소의 이미지는 등급을 가리지 않습니다. 주소에 적은 API 키는 설정 파일에 그대로 저장됩니다.

<details>
<summary>테마 파일 형식</summary>

모든 항목은 선택이지만 원본 색, 이미지, 강조색 중 하나는 있어야 합니다. 직접 적은 색이 계산한 색보다 우선합니다.

```toml
[app]
mode = "dark"             # light 또는 dark. 없으면 시스템을 따름
bg = "#13140c"
bg_panel = "#202018"
fg = "#e5e3d6"
border = "#47483b"
accent = "#c6cc79"
opacity = 80              # 패널 불투명도 (%)

[terminal.dynamic]
source-color = "#c2c2aa"  # 원본 색. 없으면 이미지에서 추출

[wallpaper]
file = "wallpaper.jpg"    # 이 파일을 기준으로 한 경로
dim = 5                   # 어둡게 (%)
blur = 0                  # 흐리게 (px)
```

</details>

## 알아 둘 점

- 색 말고는 모두 Paseo의 화면 구조에 맞춘 CSS로 동작해, Paseo 업데이트로 어긋날 수 있습니다.
- 휴대폰 앱에는 색만 적용됩니다.
- 색은 [`material-color-utilities`](https://github.com/material-foundation/material-color-utilities)로 daemon이 있는 컴퓨터에서 계산합니다. 외부에는 랜덤 이미지를 받을 때만 접속합니다.

## 개발

```bash
npm run typecheck
paseo plugin reload material-you
```
