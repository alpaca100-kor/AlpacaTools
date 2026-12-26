# 알파카 무비 메이커 JavaScript 구조

이 디렉터리는 브라우저 기반 무비 메이커의 ES 모듈입니다.

- `app.js`: DOM 연결, 기본 편집 UI 이벤트, 미리보기 및 내보내기 작업 흐름
- `mode-manager.js`: 기본 편집·동영상 크기 변경·동영상 자르기 모드의 전환과 메뉴 상태 관리
- `video-resizer-mode.js`: 독립 동영상 크기 변경 메뉴, FFmpeg 메타정보 분석, 해상도·FPS 조정 및 MP4 변환
- `video-trim-mode.js`: 독립 동영상 자르기 메뉴, FFmpeg 메타정보·코덱 분석, 시작·종료 구간 추출
- `media-utils.js`: 파일 형식 판별, 이미지/오디오 디코딩 검사, 공통 포맷 함수
- `media-manager.js`: 이미지·동영상 파일 추가 및 이미지 메모리 제한
- `transition-engine.js`: 장면 전환 설정, 타임라인 계산, Canvas 프레임 합성
- `audio-manager.js`: Web Audio API 연결과 동영상/배경음악 음량 전환
- `video-player.js`: 동영상 로딩, 대기 취소, 순차 재생 및 크로스 디졸브 동기화
- `recorder.js`: 브라우저 녹화 지원 확인, Canvas 크기 검증 및 미리보기 크기 조정
- `mp4-exporter.js`: FFmpeg.wasm 로딩, 중간 파일 전달, MP4 인코딩·결과 검증 및 리소스 해제

모듈 간 상태 전달은 팩토리 함수의 의존성 주입 방식으로 처리합니다. 화면 모드 전환은 `mode-manager.js`가 단일 경로로 관리하며, 개별 모듈은 각 모드의 활성화·비활성화와 기능 처리를 담당합니다.

새 기능을 추가할 때는 메뉴 전환을 개별 모듈에 중복 구현하지 말고 `mode-manager.js`에 모드를 등록합니다. DOM 조작과 기본 편집 흐름은 `app.js`에, 재사용 가능한 미디어 처리는 담당 모듈에 배치합니다.

FFmpeg 워커 엔트리 파일은 기존 호환성을 위해 상위 디렉터리의 `ffmpeg-worker.js`를 유지합니다.
