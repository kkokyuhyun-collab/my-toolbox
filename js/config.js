/*
  나만의 교사 도구함 설정 파일
  이 파일만 고치고 저장한 뒤, 화면을 새로 고침하면 바뀝니다.
  따옴표(" ")와 쉼표(,)는 지우지 않도록 조심하세요.
*/
const CONFIG = {
  // 앱 이름
  appName: "나만의 교사 도구함",

  // 내 이름 (비워 두면 이름표가 보이지 않습니다)
  teacherName: "김하늘 선생님",

  // 바탕색
  backgroundColor: "#1e3a5f",

  // 로그인에 쓰는 Supabase 프로젝트 주소와 공개 키
  // 공개 키(sb_publishable_...)만 적습니다. 비밀 키(sb_secret_...)는 절대 적지 마세요.
  supabaseUrl: "https://gsdmajjsljurxbksfbtu.supabase.co",
  supabaseKey: "sb_publishable_zrNWDC24L57IC79dJgeCmw_uV1-aAp9",

  // 도구 목록
  //   name: 도구 이름   desc: 짧은 설명   icon: 그림 문자   url: 열 주소
  //   ready: false 를 적으면 "준비 중"으로 보이고 눌리지 않습니다.
  //   화면 파일을 만든 뒤에는 ready: false 를 지우면 됩니다.
  toolGroups: [
    {
      name: "수업",
      tools: [
        { name: "담벼락", desc: "학생들의 생각을 모아 붙이는 곳", icon: "📌", url: "wall.html" },
        { name: "수업용 타이머", desc: "남은 시간을 크게 보여 주는 곳", icon: "⏱️", url: "timer.html" },
      ],
    },
    {
      name: "바로가기",
      tools: [
        { name: "구글 클래스룸", desc: "과제와 수업 자료", icon: "🏫", url: "https://classroom.google.com/" },
        { name: "나이스 교육정보 개방 포털", desc: "학사일정, 급식 등 공개 자료", icon: "📊", url: "https://open.neis.go.kr/" },
        { name: "에듀넷", desc: "교과별 수업 자료", icon: "📚", url: "https://www.edunet.net/" },
      ],
    },
  ],
};
