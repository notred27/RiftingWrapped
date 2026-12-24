import type { Lang } from '../../resources/locales.tsx';

export interface FaqText {
    title: string;
    description: string;
    heading: string;
    subtitle: string;
    /** Link back to the home page. English has none. */
    back?: string;
    items: { q: string; a: string }[];
}

// FAQ page in the translated languages of src/resources/locales.tsx. The
// English FAQ lives in FAQ.tsx. Each language answers the same questions.
export const FAQ_TEXT: Record<Exclude<Lang, 'en'>, Required<FaqText>> = {
    es: {
        title: 'Preguntas frecuentes: cómo funciona tu resumen de League of Legends | Rifting Wrapped',
        description: 'Cómo arma Rifting Wrapped tu resumen del año en League of Legends: de dónde salen las estadísticas, cuánto tarda, privacidad y cómo compartirlo.',
        heading: 'Preguntas frecuentes',
        subtitle: 'Cómo funciona Rifting Wrapped, de dónde salen las estadísticas y qué guardamos.',
        back: 'Volver al inicio',
        items: [
            { q: '¿Qué es Rifting Wrapped?', a: 'Rifting Wrapped es tu resumen anual personalizado de tu tiempo en la Grieta: tus estadísticas, logros y momentos memorables. Empezó como un proyecto personal, pero ahora está abierto a todos los jugadores.' },
            { q: '¿Necesito una cuenta?', a: 'No tienes que vincular ninguna cuenta ni registrarte. La primera vez que buscas tu Riot ID, reunimos tu historial público de partidas y añadimos tu cuenta a una lista para seguir actualizando tus estadísticas. No hay nada más que hacer.' },
            { q: '¿Por qué no carga mi Wrapped?', a: 'Cuando tu perfil se añade por primera vez, tus estadísticas pueden tardar un rato en estar listas. En LAN y LAS suele ser mucho más rápido que en los servidores europeos. Si después de un rato siguen sin cargar, revisa tu conexión o vuelve a intentarlo más tarde.' },
            { q: '¿Y si mis estadísticas parecen incorrectas?', a: 'A veces las partidas nuevas tardan un poco en procesarse. Recarga más tarde y, si algo sigue sin cuadrar, vuelve a mirar en uno o dos días.' },
            { q: '¿Cómo usan mis datos?', a: 'Solo procesamos datos públicos de juego que ofrece la API de Riot. Las partidas personalizadas privadas y la información personal de tu cuenta no se usan.' },
            { q: '¿Cada cuánto se actualiza Rifting Wrapped?', a: 'Las partidas nuevas se añaden por tandas, así que las más recientes pueden tardar en aparecer. El resumen completo del año se cierra al final de la temporada.' },
            { q: '¿Rifting Wrapped es gratis?', a: 'Sí, es gratis para todos. Se mantiene con algunos anuncios y donaciones.' },
            { q: '¿Qué estadísticas muestran?', a: 'Tus campeones más jugados, el total de horas jugadas, tus partidas más destacadas del año e incluso mapas de calor de dónde conseguiste asesinatos y dónde moriste.' },
            { q: '¿Para quién es Rifting Wrapped?', a: 'Para cualquiera que juegue League of Legends y quiera ver un resumen divertido de su año. Empezó como un proyecto entre amigos y ahora está abierto a todos.' },
            { q: '¿Puedo compartir mi Wrapped?', a: 'Sí. Cuando tu Wrapped esté listo, copia tu enlace y compártelo en redes sociales. Al compartirlo aparece una tarjeta personalizada con tus momentos destacados.' },
            { q: '¿Puedo comparar mi Wrapped con mis amigos?', a: 'Sí. Comparte el enlace de tu resumen y mira cómo te comparas con tus amigos, lado a lado.' },
        ],
    },
    pt: {
        title: 'Perguntas frequentes: como funciona sua retrospectiva de League of Legends | Rifting Wrapped',
        description: 'Como o Rifting Wrapped monta sua retrospectiva de League of Legends: de onde vêm as estatísticas, quanto tempo leva, privacidade e como compartilhar.',
        heading: 'Perguntas frequentes',
        subtitle: 'Como o Rifting Wrapped funciona, de onde vêm as estatísticas e o que guardamos.',
        back: 'Voltar ao início',
        items: [
            { q: 'O que é o Rifting Wrapped?', a: 'O Rifting Wrapped é a sua retrospectiva anual do tempo que você passou no Rift: suas estatísticas, conquistas e momentos marcantes. Começou como um projeto pessoal, mas agora está aberto a todos os jogadores.' },
            { q: 'Preciso de uma conta?', a: 'Você não precisa vincular nenhuma conta nem se cadastrar. Na primeira vez que você busca seu Riot ID, reunimos seu histórico público de partidas e adicionamos sua conta a uma lista para continuar atualizando suas estatísticas. Não há mais nada a fazer.' },
            { q: 'Por que minha retrospectiva não carrega?', a: 'Quando seu perfil é adicionado pela primeira vez, as estatísticas podem levar um tempo para ficar prontas. No servidor BR isso costuma ser bem mais rápido do que nos servidores europeus. Se depois de um tempo ainda não carregar, verifique sua conexão ou tente de novo mais tarde.' },
            { q: 'E se minhas estatísticas parecerem erradas?', a: 'Às vezes as partidas novas demoram um pouco para ser processadas. Atualize mais tarde e, se ainda estiver estranho, volte em um ou dois dias.' },
            { q: 'Como vocês usam meus dados?', a: 'Só processamos dados públicos de jogo disponíveis na API da Riot. Partidas personalizadas privadas e informações pessoais da sua conta não são usadas.' },
            { q: 'Quando o Rifting Wrapped é atualizado?', a: 'As partidas novas são adicionadas em lotes, então as mais recentes podem demorar a aparecer. A retrospectiva completa do ano fecha no fim da temporada.' },
            { q: 'O Rifting Wrapped é grátis?', a: 'Sim, é grátis para todos. O site se mantém com alguns anúncios e doações.' },
            { q: 'Que estatísticas vocês mostram?', a: 'Seus campeões mais jogados, o total de horas jogadas, as partidas de destaque do ano e até mapas de calor de onde você abateu inimigos e onde morreu.' },
            { q: 'Para quem é o Rifting Wrapped?', a: 'Para qualquer pessoa que jogue League of Legends e queira ver um resumo divertido do seu ano. Começou como um projeto entre amigos e agora está aberto a todos.' },
            { q: 'Posso compartilhar minha retrospectiva?', a: 'Sim. Quando ela estiver pronta, copie seu link e compartilhe nas redes sociais. O link compartilhado mostra um cartão personalizado com seus destaques.' },
            { q: 'Posso comparar minha retrospectiva com a dos meus amigos?', a: 'Sim. Compartilhe o link da sua retrospectiva e veja como você se compara com seus amigos, lado a lado.' },
        ],
    },
    vi: {
        title: 'Câu hỏi thường gặp: tổng kết năm Liên Minh Huyền Thoại hoạt động thế nào | Rifting Wrapped',
        description: 'Cách Rifting Wrapped tạo bản tổng kết năm Liên Minh Huyền Thoại của bạn: số liệu lấy từ đâu, mất bao lâu, quyền riêng tư và cách chia sẻ.',
        heading: 'Câu hỏi thường gặp',
        subtitle: 'Rifting Wrapped hoạt động thế nào, số liệu lấy từ đâu và chúng tôi lưu những gì.',
        back: 'Về trang chủ',
        items: [
            { q: 'Rifting Wrapped là gì?', a: 'Rifting Wrapped là bản tổng kết năm dành riêng cho bạn về thời gian chơi Liên Minh: số liệu, thành tích và những khoảnh khắc đáng nhớ. Ban đầu đây là một dự án cá nhân, nhưng giờ đã mở cho mọi người chơi.' },
            { q: 'Tôi có cần tạo tài khoản không?', a: 'Không. Bạn không cần liên kết hay đăng ký tài khoản. Lần đầu bạn tìm Riot ID của mình, chúng tôi lấy lịch sử đấu công khai và thêm tài khoản vào danh sách theo dõi để tiếp tục cập nhật số liệu. Bạn không cần làm gì thêm.' },
            { q: 'Vì sao bản tổng kết của tôi chưa hiện?', a: 'Khi hồ sơ của bạn mới được thêm, số liệu có thể cần một lúc để sẵn sàng. Trên máy chủ VN, việc này thường nhanh hơn nhiều so với máy chủ châu Âu. Nếu sau một lúc vẫn chưa hiện, hãy kiểm tra kết nối mạng hoặc thử lại sau.' },
            { q: 'Nếu số liệu của tôi có vẻ sai thì sao?', a: 'Đôi khi các trận mới cần thêm thời gian để xử lý. Hãy tải lại trang sau, và nếu vẫn chưa đúng thì quay lại sau một hai ngày.' },
            { q: 'Dữ liệu của tôi được dùng thế nào?', a: 'Chúng tôi chỉ xử lý dữ liệu trận đấu công khai từ API của Riot. Các trận đấu riêng tư và thông tin cá nhân trong tài khoản của bạn không được sử dụng.' },
            { q: 'Rifting Wrapped được cập nhật khi nào?', a: 'Trận mới được thêm theo từng đợt, nên các trận gần đây nhất có thể hiện lên chậm. Bản tổng kết cả năm được chốt vào cuối mùa.' },
            { q: 'Rifting Wrapped có miễn phí không?', a: 'Có, hoàn toàn miễn phí. Trang web được duy trì nhờ một ít quảng cáo và tiền ủng hộ.' },
            { q: 'Có những số liệu nào?', a: 'Tướng bạn chơi nhiều nhất, tổng số giờ đã chơi, những trận nổi bật trong năm và cả bản đồ nhiệt cho thấy bạn hạ gục đối thủ và bị hạ gục ở đâu.' },
            { q: 'Rifting Wrapped dành cho ai?', a: 'Cho bất kỳ ai chơi Liên Minh Huyền Thoại và muốn xem một bản tổng kết thú vị về năm của mình. Ban đầu đây là dự án nhỏ giữa bạn bè, giờ đã mở cho tất cả mọi người.' },
            { q: 'Tôi có thể chia sẻ bản tổng kết không?', a: 'Có. Khi bản tổng kết sẵn sàng, hãy sao chép đường dẫn và chia sẻ lên mạng xã hội. Đường dẫn sẽ hiện một thẻ riêng với những điểm nổi bật của bạn.' },
            { q: 'Tôi có thể so sánh với bạn bè không?', a: 'Có. Chia sẻ đường dẫn bản tổng kết của bạn và so sánh trực tiếp với bạn bè.' },
        ],
    },
    ko: {
        title: '롤 연말결산 자주 묻는 질문 | Rifting Wrapped',
        description: 'Rifting Wrapped가 롤 연말결산을 만드는 방법: 통계 출처, 걸리는 시간, 개인정보, 공유 방법을 알려드려요.',
        heading: '자주 묻는 질문',
        subtitle: 'Rifting Wrapped가 어떻게 작동하는지, 통계는 어디서 오는지, 무엇을 저장하는지 알려드려요.',
        back: '홈으로',
        items: [
            { q: 'Rifting Wrapped는 무엇인가요?', a: 'Rifting Wrapped는 협곡에서 보낸 1년을 정리해 주는 나만의 연말결산입니다. 통계, 기록, 기억에 남는 순간을 보여 드려요. 개인 프로젝트로 시작했지만 지금은 모든 플레이어가 이용할 수 있습니다.' },
            { q: '계정이 필요한가요?', a: '계정을 연동하거나 가입할 필요가 없습니다. 처음 Riot ID를 검색하면 공개된 전적을 가져오고, 통계를 계속 업데이트할 수 있도록 계정을 목록에 추가합니다. 그 외에는 아무것도 할 필요가 없어요.' },
            { q: '연말결산이 왜 안 나오나요?', a: '프로필이 처음 추가되면 통계가 준비되기까지 시간이 걸릴 수 있습니다. KR 서버는 보통 유럽 서버보다 훨씬 빨리 준비됩니다. 한참 지나도 나오지 않으면 인터넷 연결을 확인하거나 나중에 다시 시도해 주세요.' },
            { q: '통계가 이상해 보이면 어떻게 하나요?', a: '새 게임이 반영되기까지 시간이 조금 걸릴 때가 있습니다. 나중에 새로고침해 보고, 그래도 이상하면 하루이틀 뒤에 다시 확인해 주세요.' },
            { q: '내 데이터는 어떻게 쓰이나요?', a: 'Riot API로 공개된 게임 데이터만 사용합니다. 비공개 사용자 설정 게임이나 계정의 개인정보는 사용하지 않습니다.' },
            { q: 'Rifting Wrapped는 언제 업데이트되나요?', a: '새 게임은 한꺼번에 모아서 추가되기 때문에 최근 게임은 늦게 보일 수 있습니다. 1년 전체 결산은 시즌이 끝날 때 마무리됩니다.' },
            { q: 'Rifting Wrapped는 무료인가요?', a: '네, 누구나 무료로 이용할 수 있습니다. 약간의 광고와 후원으로 운영됩니다.' },
            { q: '어떤 통계를 보여 주나요?', a: '모스트 챔피언, 총 플레이 시간, 올해의 하이라이트 게임, 그리고 킬과 데스 위치를 보여 주는 히트맵까지 확인할 수 있어요.' },
            { q: 'Rifting Wrapped는 누구를 위한 건가요?', a: '리그 오브 레전드를 하고 1년을 재미있게 돌아보고 싶은 모든 분을 위한 서비스입니다. 친구들끼리 쓰던 작은 프로젝트로 시작해 지금은 모두에게 열려 있어요.' },
            { q: '연말결산을 공유할 수 있나요?', a: '네. 연말결산이 준비되면 링크를 복사해 SNS에 공유하세요. 공유된 링크에는 하이라이트가 담긴 카드가 표시됩니다.' },
            { q: '친구와 비교할 수 있나요?', a: '네. 연말결산 링크를 공유하고 친구와 나란히 비교해 보세요.' },
        ],
    },
};
