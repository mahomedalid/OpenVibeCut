// Social cards and video tricks. Loaded before runtime.js, which hands these its helpers.
// Cards are laid out on a 270x480 phone; video tricks on a frame 960 units tall.
(() => {
  const ICONS = {
    bell: 'M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6v-5a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1z',
    thumb: 'M2 21h3.5V9H2zM23 10a2 2 0 0 0-2-2h-6.3l1-4.6a1.5 1.5 0 0 0-2.6-1.3L7.5 8.6V21H18a2 2 0 0 0 1.84-1.2l3-7A2 2 0 0 0 23 12z',
    chat: 'M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.7-5.2A8.5 8.5 0 1 1 21 12z',
    send: 'M22 3 2 10.5l8 3L13.5 22zM10 13.5 22 3',
    save: 'M6 3h12v18l-6-4.6L6 21z',
    share: 'M14 5l8 7-8 7v-4C8 15 4.5 16.8 2 21c.5-6.8 4-11 12-12z',
    check: 'M5 12.5 10 17.5 19 7',
    yt: 'M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15V9l5.7 3z',
  };
  // The hand that taps: open as it arrives, closed on the click. [dark edge, white hand]
  const POINTER = ["M50.6557 76.6569C51.1066 77.0631 51.4179 77.3549 52.3798 78.2687C53.322 79.1636 53.7777 79.5865 54.1943 79.9403C54.3681 80.0867 54.5162 80.4781 54.5749 81.0598C54.6232 81.5385 54.6064 82.0724 54.5478 82.5869C54.5276 82.7648 54.5081 82.8931 54.4969 82.9543C54.3713 83.6407 54.8944 84.2746 55.5921 84.2817C56.22 84.2881 56.7038 84.2959 57.9843 84.3187C58.3047 84.3244 58.3047 84.3244 58.6262 84.33C62.1071 84.3899 63.8849 84.3734 65.1609 84.213C66.5247 84.0415 67.9293 82.3944 69.1435 80.3276C70.1723 82.1564 71.5995 83.9423 73.0405 84.1745C73.4983 84.2476 74.0522 84.2703 74.6941 84.2555C75.1726 84.2445 75.6791 84.2129 76.1902 84.1673C76.5756 84.1328 76.8827 84.0982 77.0662 84.0744C77.7439 83.9866 78.1874 83.3197 78.0063 82.6607C77.9672 82.5183 77.9043 82.2572 77.8409 81.9284C77.7675 81.5472 77.7144 81.1749 77.6902 80.8357C77.6749 80.6207 77.6719 80.426 77.6816 80.2577C77.6985 79.9643 77.7038 79.8001 77.712 79.4205C77.7152 79.2793 77.7152 79.2793 77.7194 79.1556C77.7352 78.751 77.7896 78.3668 77.9655 77.5289C78.0411 77.1653 78.4074 76.4694 78.9842 75.6082C79.1561 75.3518 79.3439 75.0839 79.5451 74.8074C79.9268 74.283 80.3375 73.7532 80.7484 73.2462C80.9945 72.9424 81.1848 72.7153 81.2908 72.5919C82.1795 71.3187 83.127 69.2344 83.4752 68.0158C83.8095 66.8446 84.0768 64.6877 84.2411 62.5677C84.3312 61.365 84.3645 60.3955 84.3645 58.8748C84.3647 58.608 84.3647 58.608 84.3651 58.3877C84.366 58.027 84.366 57.8905 84.3648 57.7219C84.3616 57.2611 84.3482 56.8045 84.3037 55.6398C84.2079 53.1989 82.8703 51.6207 80.8991 51.3163C79.2221 51.0574 77.1809 52.4502 77.1809 52.4502C77.1809 52.4502 76.7266 50.8818 76.4198 50.3976C75.9212 49.6195 74.6372 48.6281 73.6557 48.4349C72.6462 48.2389 71.4495 48.2606 70.3506 48.455C69.3882 48.6272 68.4295 49.4865 67.875 50.4133C67.4783 51.0745 67.8514 50.3782 67.4546 49.6943C66.9054 48.7522 65.6266 47.9086 64.4089 47.6596C63.377 47.4462 62.1948 47.5275 61.115 47.8484C59.7259 48.2635 59.5047 49.3206 59.4495 49.0179C59.2647 48.0032 59.2477 48.0699 59.1325 47.346C58.7048 44.6602 58.2261 42.8018 57.5003 41.1802C57.5421 41.2734 57.2345 40.5738 57.1226 40.3325C56.9287 39.9147 56.7353 39.5366 56.5226 39.1729C55.8671 38.052 55.1158 37.2127 54.1733 36.7359C52.5365 35.907 50.0831 36.3104 48.9201 37.6679C47.7653 39.0169 47.5727 41.2723 47.8636 44.0634C47.9746 45.147 48.3639 47.1254 48.7169 48.5878C48.8417 49.0953 48.9511 49.5582 49.1517 50.4133C49.1861 50.5587 49.1861 50.5587 49.2209 50.7042C49.3761 51.3514 49.5122 51.8838 49.6746 52.4681C49.6576 52.4072 49.9657 53.5004 50.0313 53.7423C50.0531 53.8231 50.0531 53.8231 50.0747 53.9042C50.1972 54.3655 50.3169 54.8629 50.504 55.6931C50.6064 56.1495 50.7063 56.6372 50.804 57.1541C51.0705 58.5639 51.0718 58.2703 50.8153 57.9697C50.6381 57.762 50.4714 57.5734 50.3104 57.3995C50.0111 57.0764 49.7359 56.8092 49.4747 56.5961C47.5715 55.0389 46.4053 54.3509 44.8042 54.1998C42.178 53.9475 39.6856 55.8026 39.3109 58.3062C39.0804 59.8413 39.1547 60.5479 39.8648 61.9045C40.2556 62.6375 40.9166 63.5228 42.15 65.0466C42.2255 65.1398 42.2255 65.1398 42.3009 65.2328C43.8148 67.0984 43.9798 67.3056 44.3397 67.827C45.3128 69.239 47.6816 73.2934 48.1122 73.8378L50.6557 76.6569Z","M44.048 63.815C43.9734 63.7229 43.9734 63.7229 43.8989 63.631C42.767 62.2326 42.1464 61.4014 41.8542 60.8535C41.3958 59.9776 41.3708 59.7402 41.536 58.6398C41.7302 57.3424 43.1315 56.2994 44.5909 56.4396C45.6007 56.5349 46.483 57.0554 48.0511 58.3385C48.2209 58.477 48.4256 58.6758 48.6598 58.9286C48.7983 59.0781 48.9452 59.2443 49.1038 59.4302C49.342 59.7093 50.1448 60.6917 50.0266 60.5488C50.201 60.7585 50.3258 60.921 50.4683 61.1201C50.7506 61.5231 50.9094 61.747 51.1245 62.0338C51.0237 61.8991 51.7687 62.9291 51.9265 63.0797C52.7623 63.8775 53.9726 63.2055 53.8967 62.1423C53.8841 61.9648 53.8424 61.7731 53.7552 61.4383C53.4106 58.9806 53.29 58.1918 53.0149 56.7361C52.9126 56.1954 52.8077 55.6831 52.6992 55.1995C52.5062 54.3428 52.3802 53.8193 52.2494 53.3268C52.2261 53.2396 52.2261 53.2396 52.2028 53.1533C52.1338 52.8988 51.8211 51.7892 51.8419 51.8636C51.6879 51.3096 51.5583 50.8024 51.4089 50.1796C51.375 50.0377 51.375 50.0377 51.3411 49.8949C51.1417 49.0444 51.0295 48.5696 50.903 48.0551C50.573 46.6881 50.2002 44.7935 50.1016 43.832C49.8752 41.6594 50.0315 39.8295 50.6291 39.1314C51.0958 38.5867 52.4183 38.3692 53.1573 38.7434C53.6405 38.9879 54.1234 39.5274 54.5803 40.3087C54.7532 40.6044 54.9155 40.9215 55.0816 41.2794C55.1821 41.4962 55.4803 42.1746 55.4468 42.0995C56.0777 43.5093 56.5112 45.1922 56.9105 47.6997C57.0287 48.4427 57.1749 49.2844 57.3624 50.3142C57.4182 50.6196 57.4182 50.6196 57.4741 50.9236C58.3783 55.8296 58.3121 55.4578 58.3251 55.8491C58.3725 57.2765 60.4794 57.3099 60.5721 55.8848C60.6015 55.4328 60.5911 55.0293 60.5389 53.8704C60.5315 53.7064 60.5315 53.7064 60.5244 53.5431C60.4788 52.4754 60.4814 51.8611 60.5446 51.5119C60.6596 50.8752 61.2312 50.162 61.7576 50.0047C62.4969 49.785 63.3068 49.7293 63.9557 49.8634C64.5768 49.9905 65.3016 50.4686 65.5096 50.8253C65.7602 51.2573 65.9751 51.9154 66.1398 52.7312C66.2727 53.3897 66.3642 54.096 66.4285 54.85C66.4486 55.0845 66.4616 55.2658 66.4817 55.5656C66.4902 55.6911 66.4902 55.6911 66.4988 55.7947C66.5036 55.8466 66.5036 55.8466 66.5153 55.9287C66.5244 55.9862 66.5244 55.9862 66.5673 56.1319C66.5892 56.5454 66.5892 56.5454 68.2498 56.6987C68.7457 56.0992 68.7457 56.0992 68.7321 55.9941C68.8133 55.639 68.8631 55.2433 68.9339 54.4997C68.9792 54.0163 69.002 53.7787 69.0287 53.5322C69.139 52.5118 69.2792 51.8635 69.4502 51.5786C69.6623 51.224 70.4095 50.7301 70.7447 50.6702C71.5863 50.5213 72.5105 50.5046 73.2241 50.6431C73.5473 50.7067 74.3357 51.3155 74.5223 51.6068C74.9055 52.2114 75.2782 54.1609 75.4881 56.0951C75.455 56.222 75.455 56.222 75.9702 56.9579C77.7412 56.756 77.7412 56.756 77.6915 56.4362C77.7382 56.3223 77.7754 56.1905 77.828 55.9858C77.9546 55.5067 78.0385 55.2285 78.1635 54.9168C78.2499 54.7011 78.3411 54.5167 78.4345 54.3699C78.7965 53.8001 79.7338 53.413 80.5557 53.54C81.4385 53.6763 82.001 54.3399 82.0554 55.7269C82.099 56.8681 82.1119 57.3069 82.1149 57.7375C82.116 57.8965 82.116 58.024 82.1151 58.3828C82.1147 58.6046 82.1147 58.6046 82.1145 58.8748C82.1145 60.3415 82.0831 61.2554 81.9976 62.3968C81.8458 64.3566 81.5893 66.4252 81.3117 67.398C81.0283 68.3898 80.1823 70.2507 79.5125 71.2185C79.4649 71.2644 79.261 71.5079 79.0004 71.8295C78.5666 72.3647 78.1327 72.9245 77.7259 73.4834C77.5083 73.7825 77.3038 74.074 77.1149 74.356C76.3839 75.4473 75.9148 76.3384 75.763 77.0689C75.5637 78.0181 75.4925 78.5216 75.4711 79.0674C75.4659 79.222 75.4659 79.222 75.4626 79.3718C75.4549 79.726 75.4503 79.869 75.4354 80.128C75.4196 80.4 75.4241 80.6896 75.4459 80.9954C75.4771 81.4333 75.4459 82.0318 75.4459 82.0318C75.4459 82.0318 75.066 81.9963 74.6423 82.0061C74.1248 82.018 73.6944 82.0003 73.3969 81.9528C72.9678 81.8837 71.8089 80.4335 71.2155 79.3037C70.3087 77.5744 68.1073 77.6583 67.205 79.1854C66.3911 80.5709 65.226 81.9371 64.8802 81.9805C63.7563 82.1219 62.016 82.138 58.6649 82.0803C58.3445 82.0747 58.3445 82.0747 58.0244 82.069C56.7377 82.0461 56.7872 82.2633 56.8135 82.0318C56.8887 81.3709 56.8802 81.4947 56.8135 80.8339C56.7017 79.7259 56.3598 78.8224 55.6472 78.2223C55.2786 77.9093 54.8377 77.5001 53.9522 76.659C52.9405 75.6979 52.6237 75.401 52.2332 75.0578L49.8293 72.3856C49.5654 72.0482 47.2492 68.0838 46.1919 66.5494C45.7805 65.9537 45.6267 65.7603 44.048 63.815ZM72.5742 63.8262V74.2032C72.5742 75.7032 74.8242 75.7032 74.8242 74.2032V63.8262C74.8242 62.3262 72.5742 62.3262 72.5742 63.8262ZM66.4794 63.8246L66.5274 74.2436C66.5343 75.7436 68.7843 75.7332 68.7774 74.2332L68.7294 63.8142C68.7225 62.3142 66.4725 62.3246 66.4794 63.8246ZM62.8521 74.1852L62.7891 63.9072C62.7799 62.4072 60.5299 62.421 60.5391 63.921L60.6021 74.199C60.6113 75.6989 62.8613 75.6851 62.8521 74.1852Z"];
  const GRAB = ["M46.3284 44.0535C44.0986 44.8824 43.1609 46.4929 43.0993 48.1936C43.059 49.3137 43.2993 50.3731 43.7927 51.7544C43.7149 51.5364 44.083 52.6329 44.1562 52.8753C44.3078 53.3829 42.6966 52.6993 41.7149 52.8975C40.624 53.111 39.1714 54.0475 38.4147 55.2902C37.5254 56.7465 37.4818 58.4212 38.1676 61.4349C38.5424 63.077 39.2648 64.46 40.2999 65.7728C40.7598 66.356 42.014 67.7145 42.1091 67.8356L44.6548 70.6574C45.1072 71.065 45.4286 71.366 46.3825 72.2715C47.3268 73.1678 47.7766 73.5855 48.1918 73.9394C48.3671 74.0872 48.5153 74.4786 48.574 75.0603C48.6223 75.539 48.6055 76.0729 48.5469 76.5874C48.5267 76.7653 48.5071 76.8936 48.496 76.9548C48.3703 77.6416 48.894 78.2758 49.5922 78.2822C50.2398 78.2882 50.7481 78.2962 52.0587 78.3193C52.3432 78.3243 52.3432 78.3243 52.6285 78.3292C56.1348 78.3893 57.8878 78.3736 59.1627 78.2135C60.5256 78.0417 61.9423 76.3805 63.1437 74.3262C64.1724 76.1587 65.5995 77.9436 67.0424 78.1724C67.4954 78.2456 68.0485 78.2692 68.6888 78.2552C69.1708 78.2446 69.6809 78.2131 70.1953 78.1672C70.5784 78.1329 70.8834 78.0986 71.0654 78.0749C71.7431 77.9869 72.1864 77.3201 72.0054 76.6612C71.9663 76.5189 71.9034 76.2577 71.84 75.9287C71.7663 75.5457 71.713 75.1715 71.689 74.8307C71.674 74.6168 71.671 74.4229 71.6807 74.255C71.6985 73.9608 71.7041 73.796 71.7131 73.4117C71.7164 73.277 71.7164 73.277 71.7205 73.1581C71.7368 72.7488 71.7907 72.3634 71.9651 71.5242C72.0401 71.1638 72.407 70.4676 72.9847 69.6059C73.1561 69.3502 73.3435 69.0832 73.5441 68.8076C73.9258 68.2834 74.3365 67.7536 74.7474 67.2467C74.9936 66.943 75.1839 66.7158 75.2899 66.5924C76.1802 65.3211 77.1283 63.2377 77.4773 62.0163C77.8125 60.8417 78.0844 58.6413 78.2404 56.5656C78.3302 55.3666 78.3636 54.3942 78.3636 52.8753C78.3638 52.5825 78.3638 52.5825 78.3645 52.3452C78.3655 52.0117 78.3655 52.0117 78.3648 51.7238C78.3621 51.2533 78.3482 50.7841 78.3027 49.6386C78.2088 47.1998 76.8712 45.6213 74.8992 45.3168C73.2219 45.0579 71.7234 45.5625 71.0654 46.2656C70.8388 46.5078 71.0765 45.4311 70.4176 44.3961C69.9243 43.6209 68.638 42.6289 67.6548 42.4355C66.6483 42.2394 65.4486 42.2611 64.3496 42.4555C63.3869 42.6278 62.2914 43.4677 61.7344 44.3961C61.362 45.0167 61.8509 44.3784 61.4533 43.6941C60.9064 42.7514 59.6307 41.9095 58.411 41.6601C57.3716 41.4459 56.1855 41.5265 55.1126 41.8503C53.8125 42.2376 52.0587 43.6941 52.2656 45.3168C51.2344 43.6941 48.5148 43.2427 46.3284 44.0535Z","M51.6701 49.6683C51.7544 49.9258 51.2901 48.4753 51.146 48.0622C50.9968 47.6344 50.8586 47.2795 50.729 46.9984C50.3452 46.1662 48.3158 45.7161 47.1116 46.1627C45.829 46.6395 45.3791 47.4122 45.3478 48.2747C45.3202 49.0424 45.5064 49.863 45.9116 50.9974C45.8048 50.6986 46.3451 52.1709 46.4415 52.4903C46.5457 52.8391 46.7028 53.1959 46.9644 53.7041L47.1022 53.9718L47.1022 53.9719C47.5495 54.8403 47.6251 54.9871 47.6725 55.1426C47.6821 55.1742 47.6906 55.2062 47.7007 55.2446L47.7008 55.2447C47.712 55.287 47.7252 55.3372 47.7444 55.4034C47.8421 55.7338 47.8912 55.9321 47.9082 56.1147C48.0084 57.19 46.7978 57.8627 45.9566 57.0929C45.8311 56.9779 45.7372 56.8608 45.5556 56.6159L45.5467 56.6038L45.5467 56.6038C45.3588 56.3476 45.2351 56.1791 45.1284 56.0367C44.9729 55.8305 44.8586 55.7039 44.7558 55.6154C44.6893 55.5581 44.6175 55.5079 44.5103 55.4441C44.4197 55.3902 44.316 55.3332 44.019 55.1712C43.8082 55.0548 42.6686 55.0003 42.1536 55.1043C41.6502 55.2028 40.748 55.7844 40.3357 56.4616C39.8234 57.3005 39.7937 58.4404 40.3614 60.9349C40.6548 62.2208 41.2246 63.3116 42.0667 64.3795C42.3057 64.6826 42.8754 65.3166 43.3045 65.7942C43.5708 66.0905 43.7829 66.3267 43.8284 66.3861L46.2323 69.0583C46.6239 69.4025 46.9513 69.7091 47.951 70.6581C48.843 71.5048 49.279 71.9097 49.6463 72.2228C50.3588 72.8229 50.7008 73.7264 50.8126 74.8344C50.8426 75.1319 50.7156 75.4026 50.6177 75.611C50.4982 75.8657 50.4223 76.0275 50.729 76.0323C51.0662 76.0375 51.5997 76.0519 52.0319 76.0635L52.0335 76.0635L52.0374 76.0636C52.318 76.0712 52.5552 76.0776 52.667 76.0795C56.0425 76.1373 57.7597 76.122 58.8818 75.9811C59.2265 75.9376 60.3984 74.5634 61.204 73.1859C62.1064 71.6588 64.3077 71.5749 65.2146 73.3041C65.8077 74.4335 66.966 75.8821 67.3981 75.9506C67.6952 75.9987 68.1241 76.0169 68.6396 76.0057C69.0657 75.9963 69.7622 76.0323 69.7622 76.0323C69.7622 76.0323 69.4756 75.4289 69.4446 74.9887C69.4232 74.6846 69.4188 74.3965 69.4346 74.1225C69.4504 73.8603 69.4553 73.7172 69.4637 73.3588L69.4638 73.3581C69.4654 73.2883 69.4663 73.2527 69.4673 73.2171C69.4684 73.1803 69.4697 73.1435 69.4723 73.0687C69.494 72.5209 69.5644 72.0177 69.7622 71.0659C69.9142 70.3359 70.3838 69.4448 71.1158 68.3529C71.3043 68.0718 71.5081 67.7813 71.7251 67.4832C72.1318 66.9246 72.5657 66.365 72.9995 65.8299C73.2601 65.5083 73.464 65.2649 73.5126 65.2174C74.1839 64.251 75.0299 62.3921 75.3138 61.3985C75.5922 60.423 75.8524 58.3161 75.9967 56.3972C76.0821 55.2569 76.1136 54.3402 76.1136 52.8752C76.1138 52.5779 76.1138 52.5779 76.1145 52.3385C76.1151 52.1555 76.1153 52.0734 76.1153 51.9913C76.1153 51.9245 76.1152 51.8577 76.1148 51.7366C76.1124 51.2983 76.0991 50.8496 76.0544 49.7265C76.001 48.34 75.439 47.6768 74.5559 47.5404C73.7335 47.4135 72.7955 47.8007 72.4328 48.3716C72.3392 48.5182 72.2479 48.7032 72.1613 48.92C72.0374 49.2304 71.9553 49.5038 71.8281 49.9865C71.7757 50.1912 71.7381 50.3244 71.6902 50.4401C71.7005 50.52 71.7083 50.5802 71.688 50.6286C71.6257 50.7766 71.3002 50.8138 69.9791 50.9648L69.9791 50.9647C69.4564 50.234 69.4564 50.234 69.4871 50.0952C69.2767 48.1509 68.9068 46.2126 68.5195 45.6042C68.3353 45.3148 67.5478 44.7075 67.2225 44.6435C66.5119 44.5051 65.5851 44.5218 64.7437 44.6706C64.4075 44.7308 63.6632 45.2225 63.4493 45.579C63.2939 45.8379 63.1446 46.485 63.0309 47.4207C62.9813 47.8296 62.8241 49.4741 62.8643 49.0742C62.8206 49.5092 62.7837 49.7847 62.727 50.0251C62.7066 50.1123 62.7066 50.1123 62.6002 50.3338C62.2588 50.8408 62.2588 50.8408 61.0204 50.7047C60.6121 50.4409 60.3532 48.3823 60.2193 47.3177C60.184 47.0367 60.1573 46.8249 60.139 46.7336C59.9744 45.9162 59.7596 45.2577 59.5075 44.8238C59.3002 44.4666 58.5798 43.9911 57.9585 43.8641C57.3028 43.7289 56.4926 43.784 55.7588 44.0054C55.1874 44.1756 54.7039 44.6914 54.4291 45.4054C54.2817 45.7871 54.1898 46.4347 54.1503 47.3214C54.1332 47.7057 54.1278 47.9983 54.1205 48.7004C54.1143 49.2992 54.1087 49.5567 54.0915 49.8199C54.1165 49.8767 54.1359 49.9207 54.1363 49.9649C54.1378 50.1159 53.9187 50.269 52.951 50.9457C52.0945 50.5352 51.9324 50.4575 51.8983 50.342C51.8903 50.3151 51.8893 50.2861 51.8881 50.2503V50.2503C51.8213 50.1129 51.7615 49.9474 51.6701 49.6683ZM67.6991 69.3282C67.0778 69.3282 66.5741 68.8245 66.5741 68.2032V57.8262C66.5741 57.2049 67.0778 56.7012 67.6991 56.7012C68.3204 56.7012 68.8241 57.2049 68.8241 57.8262V68.2032C68.8241 68.8245 68.3204 69.3282 67.6991 69.3282ZM60.5274 68.2434C60.5302 68.8647 61.0362 69.3661 61.6576 69.3632C62.2789 69.3603 62.7802 68.8543 62.7774 68.233L62.7294 57.814C62.7265 57.1927 62.2205 56.6914 61.5992 56.6942C60.9779 56.6971 60.4765 57.2031 60.4794 57.8244L60.5274 68.2434ZM55.6572 56.7891C56.2785 56.7853 56.7852 57.2859 56.789 57.9072L56.852 68.1852C56.8559 68.8065 56.3553 69.3132 55.734 69.317C55.1126 69.3209 54.6059 68.8203 54.6021 68.199L54.5391 57.921C54.5353 57.2997 55.0359 56.7929 55.6572 56.7891Z"];
  const CLICK = 2; // the second inside a card when the finger lands

  window.RVFX_MORE = (kit) => {
    const { text, wide, fit, wrap, shadow, noShadow, avatar, cover, tinted, ramp, out, back, clamp, random, mk } = kit;
    const hash = (n) => random(n, 127.1);
    let sheet, mist;

    // ---- Cards ----
    function icon(g, name, x, y, size, color = '#fff', { line = false, width = 2, turn = 0 } = {}) {
      g.save(); g.translate(x, y); g.rotate(turn); g.scale(size / 24, size / 24); g.translate(-12, -12);
      const path = new Path2D(ICONS[name]);
      g.lineWidth = width; g.lineJoin = g.lineCap = 'round'; g.fillStyle = g.strokeStyle = color;
      if (line) g.stroke(path); else g.fill(path);
      g.restore();
    }
    const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } };
    const lift = (g, e, blur, alpha) => { shadow(g, blur * e.px, alpha, (blur / 3) * e.px); };
    /**
     * Sets up the phone-sized page a card is drawn on, rising in and leaving. `middle` is the card's own centre,
     * moved to where the person clicked. Returns what the card needs to draw itself.
     */
    function page(g, e, middle, { rise = true } = {}) {
      const screen = g.getTransform(), S = 1280 / 480;
      const p = out(ramp(e.t, 0.1, 0.55)), gone = ramp(e.t, e.d - 0.35, e.d);
      g.translate((e.W - 270 * S) / 2, 0); g.scale(S, S);
      if (e.at) g.translate((e.at.x - e.W / 2) / S, clamp(e.at.y / S, 40, 440) - middle);
      if (rise) g.translate(0, (1 - p) * 45 + gone * 18);
      g.globalAlpha = clamp(p * 1.6) * (1 - gone);
      return { screen, p, done: e.t >= CLICK, press: 1 - 0.09 * Math.sin(Math.PI * ramp(e.t, CLICK - 0.1, CLICK + 0.14)) };
    }
    /** Frosted glass: the picture behind it, softened. */
    function glass(g, e, screen, x, y, w, h, r) {
      mist ??= mk(54, 96);
      const m = mist.getContext('2d'); m.clearRect(0, 0, 54, 96); m.drawImage(e.base, 0, 0, 54, 96);
      g.save(); lift(g, e, 40, 0.35); box(g, x, y, w, h, r, 'rgba(40,42,48,.55)'); noShadow(g); g.clip();
      g.setTransform(screen); g.imageSmoothingQuality = 'high'; g.drawImage(mist, 0, 0, e.W, 1280); g.restore();
      g.save(); box(g, x, y, w, h, r, 'rgba(255,255,255,.14)'); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,255,255,.32)'; g.stroke(); g.restore();
    }
    const swell = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
    /** How much a bell leans as it rings, from the second it starts. */
    const ring = (t, from) => (t < from || t > from + 0.8 ? 0 : Math.sin((t - from) * 26) * 0.4 * (1 - (t - from) / 0.8));
    function finger(g, e, x, y) {
      const come = out(ramp(e.t, CLICK - 1, CLICK - 0.1)), go = ramp(e.t, CLICK + 0.35, CLICK + 0.9);
      if (e.t < CLICK - 1 || go >= 1) return;
      const [edge, hand] = e.t >= CLICK - 0.1 && e.t < CLICK + 0.3 ? GRAB : POINTER;
      g.save(); g.globalAlpha *= clamp(come * 2.5) * (1 - go);
      g.translate(x + (1 - come) * 55 + go * 25, y + (1 - come) * 80 + go * 40); g.scale(0.55, 0.55); g.translate(-52, -38);
      lift(g, e, 10, 0.35); g.fillStyle = '#000'; g.fill(new Path2D(edge), 'evenodd'); noShadow(g);
      g.fillStyle = '#fff'; g.fill(new Path2D(hand), 'evenodd'); g.restore();
    }
    const who = (g, name, line, x, y, room, color = '#fff', soft = '#d5d7dc') => {
      if (!line) return text(g, name, x, y, fit(g, name, 13, room, 700), { color, weight: 700 });
      text(g, name, x, y - 7.5, fit(g, name, 13, room, 700), { color, weight: 700 });
      text(g, line, x, y + 8.5, fit(g, line, 11, room, 400), { color: soft, weight: 400 });
    };
    /** A rounded button with an icon and a word, centred as one. */
    function button(g, x, y, w, h, fill, label, { color = '#fff', size = 12, mark } = {}) {
      box(g, x, y, w, h, h / 2, fill);
      const word = wide(g, label, size, 700), extra = mark ? size + 7 : 0, left = x + (w - word - extra) / 2;
      if (mark) icon(g, mark, left + size / 2 + 1, y + h / 2, size + 3, color, { line: mark === 'check', width: 2.8 });
      if (label) text(g, label, left + extra, y + h / 2 + 0.5, size, { color, weight: 700 });
    }
    const handle = (c) => (c.username ? `@${String(c.username).replace(/^@/, '')}` : '');

    const cards = {
      'yt-glass'(g, e) {
        const c = e.c, name = c.name || c.username || 'Your channel', k = page(g, e, 322);
        glass(g, e, k.screen, 14, 264, 242, 116, 24);
        avatar(g, 50, 300, 22, e.photo, name);
        who(g, name, c.line || handle(c), 82, 300, 160);
        swell(g, 115, 350, k.press, () => button(g, -87, -16, 174, 32, k.done ? 'rgba(255,255,255,.2)' : '#ff0033', k.done ? 'Subscribed' : 'Subscribe', { mark: k.done ? 'check' : 'yt' }));
        box(g, 210, 334, 32, 32, 16, 'rgba(255,255,255,.2)'); icon(g, 'bell', 226, 350, 17, '#fff', { turn: ring(e.t, CLICK + 0.4) });
        finger(g, e, 124, 355);
      },
      'yt-island'(g, e) {
        const c = e.c, name = c.name || c.username || 'Your channel';
        const k = page(g, e, 53, { rise: false });
        const open = out(ramp(e.t, 0.3, 0.85)) * (1 - ramp(e.t, e.d - 0.55, e.d - 0.2)), w = 84 + 156 * open, h = 30 + 32 * open;
        g.save(); lift(g, e, 28, 0.5); box(g, 135 - w / 2, 22, w, h, h / 2, '#000'); noShadow(g); g.clip();
        g.globalAlpha *= clamp((open - 0.6) / 0.4);
        avatar(g, 46, 53, 19, e.photo, name);
        who(g, name, handle(c), 74, 53, 84, '#fff', '#aaa');
        swell(g, 204, 53, k.press, () => {
          box(g, -39, -15, 78, 30, 15, k.done ? '#2a2a2a' : '#ff0033');
          if (k.done) icon(g, 'bell', 0, 0, 15, '#fff', { turn: ring(e.t, CLICK + 0.4) }); else text(g, 'Subscribe', 0, 0.5, 12, { weight: 700, align: 'center' });
        });
        g.restore();
        finger(g, e, 204, 55);
      },
      'yt-bell'(g, e) {
        const k = page(g, e, 340), turned = out(ramp(e.t, CLICK + 0.05, CLICK + 0.45)), w = 200 - 144 * turned;
        const wave = ramp(e.t, CLICK + 0.5, CLICK + 1.2);
        if (wave > 0 && wave < 1) { g.save(); g.globalAlpha *= 0.8 * (1 - wave); g.beginPath(); g.arc(135, 340, 28 + 28 * wave, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.restore(); }
        swell(g, 135, 340, k.press, () => {
          lift(g, e, 36, 0.45); box(g, -w / 2, -28, w, 56, 28, turned > 0.5 ? '#fff' : '#ff0033'); noShadow(g);
          if (turned > 0.5) icon(g, 'bell', 0, 0, 28, '#0f0f0f', { turn: ring(e.t, CLICK + 0.5) });
          else { g.save(); g.globalAlpha *= 1 - turned * 2; const word = wide(g, 'Subscribe', 17, 800); icon(g, 'yt', -(word + 30) / 2 + 11, 0, 22); text(g, 'Subscribe', -(word + 30) / 2 + 30, 1, 17, { weight: 800 }); g.restore(); }
        });
        finger(g, e, 150, 345);
      },
      'yt-channel'(g, e) {
        const c = e.c, name = c.name || c.username || 'Your channel', k = page(g, e, 303);
        glass(g, e, k.screen, 36, 226, 198, 154, 30);
        g.beginPath(); g.arc(135, 228, 35, 0, 7); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
        avatar(g, 135, 228, 32, e.photo, name);
        text(g, name, 135, 278, fit(g, name, 16, 170, 800), { weight: 800, align: 'center' });
        swell(g, 135, 315, k.press, () => button(g, -83, -18, 166, 36, k.done ? '#ff0033' : '#fff', k.done ? 'Subscribed' : 'Subscribe', { color: k.done ? '#fff' : '#111', mark: k.done ? 'check' : undefined }));
        icon(g, 'thumb', 82, 355, 19); icon(g, 'chat', 135, 355, 19, '#fff', { line: true }); icon(g, 'share', 188, 355, 19);
        finger(g, e, 144, 320);
      },
      'save-post'(g, e) {
        const k = page(g, e, 345), drop = ramp(e.t, CLICK, CLICK + 0.35);
        g.save(); lift(g, e, 40, 0.45); box(g, 14, 314, 242, 62, 16, '#1c1c1f'); noShadow(g); g.restore();
        g.save(); box(g, 26, 324, 42, 42, 9); g.clip(); cover(g, e.base, 26, 324, 42, 42); g.restore();
        who(g, e.c.title || 'Save this for later', e.c.line || '', 79, 345, 134, '#fff', '#aaa');
        icon(g, 'save', 231, 345, 26, '#fff', { line: true });
        if (drop > 0) { g.save(); g.globalAlpha *= clamp(drop * 2); swell(g, 231, 345 - 30 * (1 - out(drop)), 1.4 - 0.4 * back(drop), () => icon(g, 'save', 0, 0, 26)); g.restore(); }
        finger(g, e, 231, 347);
      },
      'sticker-note'(g, e) {
        const words = e.c.note || 'save this before you forget';
        const hand = '"Bradley Hand", "Comic Sans MS", cursive';
        page(g, e, 310, { rise: false });
        g.font = `700 25px ${hand}`;
        const lines = [''];
        for (const word of words.split(/\s+/)) { const next = `${lines.at(-1)} ${word}`.trim(); if (g.measureText(next).width > 150 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next; }
        const shown = lines.slice(0, 4), h = 58 + shown.length * 27, slap = ramp(e.t, 0.2, 0.55), gone = ramp(e.t, e.d - 0.35, e.d);
        if (slap <= 0) return;
        g.translate(135, 368 - h / 2 + gone * 30); g.rotate(-0.07 - 0.14 * (1 - out(slap))); const s = 1.5 - 0.5 * out(slap); g.scale(s, s);
        lift(g, e, 36, 0.45); box(g, -89, -h / 2, 178, h, 4, '#fff7c2'); noShadow(g);
        g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(-27, -h / 2 - 8, 54, 16);
        g.font = `700 25px ${hand}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a2400';
        shown.forEach((line, i) => g.fillText(line, 0, -h / 2 + 28 + i * 27, 162));
        icon(g, 'save', 0, h / 2 - 22, 24, '#2a2400');
      },
      'comment-word'(g, e) {
        const word = (e.c.word || 'GUIDE').toUpperCase(), k = page(g, e, 340);
        const size = fit(g, `Comment "${word}"`, 19, 236, 800), lead = wide(g, 'Comment ', size, 800), whole = lead + wide(g, `"${word}"`, size, 800);
        g.save(); lift(g, e, 12, 0.7);
        text(g, 'Comment ', 135 - whole / 2, 316, size, { weight: 800 }); text(g, `"${word}"`, 135 - whole / 2 + lead, 316, size, { weight: 800, color: '#25f4ee' });
        g.restore();
        box(g, 12, 336, 246, 44, 22, '#fff');
        avatar(g, 35, 358, 15, e.photo, e.c.username || 'you');
        const typed = word.slice(0, Math.ceil(word.length * ramp(e.t, 0.8, CLICK - 0.3))), typeSize = fit(g, word, 14, 150, 600);
        text(g, typed, 58, 358.5, typeSize, { color: '#161823' });
        if (!k.done) { g.fillStyle = '#fe2c55'; g.fillRect(59 + wide(g, typed, typeSize), 350, 1.5, 16); }
        swell(g, 236, 358, k.press, () => { box(g, -16, -16, 32, 32, 16, '#fe2c55'); icon(g, 'send', 0, 0, 16, '#fff', { line: true }); });
        finger(g, e, 236, 362);
      },
      'comment-glass'(g, e) {
        const word = (e.c.word || 'GUIDE').toUpperCase(), k = page(g, e, 308);
        glass(g, e, k.screen, 14, 237, 242, 143, 26);
        text(g, 'Comment the word', 135, 259, 12, { color: '#e3e5ea', align: 'center' });
        text(g, word, 135, 293, fit(g, word, 42, 214, 900), { weight: 900, align: 'center' });
        box(g, 28, 326, 214, 40, 20, 'rgba(0,0,0,.35)');
        avatar(g, 48, 346, 14, e.photo, e.c.username || 'you');
        text(g, word.slice(0, Math.ceil(word.length * ramp(e.t, 0.8, CLICK - 0.3))), 70, 346.5, fit(g, word, 14, 130, 600), {});
        swell(g, 222, 346, k.press, () => { box(g, -15, -15, 30, 30, 15, '#fff'); icon(g, 'send', 0, 0, 15, '#111', { line: true }); });
        finger(g, e, 222, 350);
      },
    };

    // ---- Video tricks ----
    /** The frame these are laid out on: 960 tall, as wide as the video's shape. */
    function set(g, e) {
      const s = 1280 / 960, w = e.W / s, px = e.px / s;
      g.scale(s, s);
      return { w, cx: w / 2, px: px * s, full: (img) => g.drawImage(img, 0, 0, w, 960), fill: (style) => { g.fillStyle = style; g.fillRect(0, 0, w, 960); }, head: e.headY / s };
    }
    const filtered = (g, v, filter, img = null, e = null) => { g.save(); g.filter = filter; v.full(img ?? e.base); g.restore(); };
    /** One picture of the effect's own sheet of frames, filling a box. Without a sheet, the frame on screen. */
    function moment(g, e, i, x, y, w, h) {
      const r = e.reel;
      if (!r) return cover(g, e.base, x, y, w, h);
      const n = clamp(Math.round(i), 0, r.count - 1), cw = r.image.naturalWidth / r.cols, ch = r.image.naturalHeight / r.rows;
      const s = Math.max(w / cw, h / ch);
      g.drawImage(r.image, (n % r.cols) * cw + (cw - w / s) / 2, Math.floor(n / r.cols) * ch + (ch - h / s) / 2, w / s, h / s, x, y, w, h);
    }
    const count = (e) => e.reel?.count ?? 1;
    const edges = (e, long = 0.3) => out(ramp(e.t, 0, long)) * (1 - ramp(e.t, e.d - long, e.d));
    /** Your cut-out over the top edge of a window, so your head comes out of it. */
    const over = (g, v, e, until) => { g.save(); g.beginPath(); g.rect(0, 0, v.w, until); g.clip(); v.full(e.person); g.restore(); };
    const tag = (g, s, x, y, size, weight = 800, color = '#fff', align = 'center') => text(g, s, x, y, size, { weight, color, align });
    /** A copy of the frame's size to build something on before it goes on screen. */
    function paper(g) {
      sheet ??= mk(1, 1);
      if (sheet.width !== g.canvas.width || sheet.height !== g.canvas.height) { sheet.width = g.canvas.width; sheet.height = g.canvas.height; }
      const a = sheet.getContext('2d');
      a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, sheet.width, sheet.height); a.setTransform(g.getTransform());
      return a;
    }
    const stamp = (g, alpha = 1) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha; g.drawImage(sheet, 0, 0); g.restore(); };

    const tricks = {
      'frame-breakout'(g, e) {
        const v = set(g, e), p = out(ramp(e.t, 0.2, 0.8)) * (1 - out(ramp(e.t, e.d - 0.45, e.d - 0.05)));
        const top = clamp(v.head + 135, 220, 520) * p, x = 40 * p, w = v.w - 80 * p, h = 960 - 110 * p - top;
        filtered(g, v, `blur(${24 * p * v.px}px) brightness(${1 - 0.55 * p})`, null, e);
        const card = () => box(g, x, top, w, h, 44 * p);
        g.save(); lift(g, e, 40, 0.6); box(g, x, top, w, h, 44 * p, '#000'); g.restore();
        g.save(); card(); g.clip(); v.full(e.base); g.restore();
        if (p > 0.02) { card(); g.lineWidth = 6 * p; g.strokeStyle = '#fff'; g.stroke(); }
        g.save(); card(); g.rect(0, 0, v.w, top + 44 * p); g.clip(); v.full(e.person); g.restore();
      },
      'phone-breakout'(g, e) {
        const v = set(g, e), p = out(ramp(e.t, 0.1, 0.7)) * (1 - ramp(e.t, e.d - 0.4, e.d));
        if (p <= 0) return;
        const back_ = g.createLinearGradient(0, 0, v.w, 960); back_.addColorStop(0, '#1b1140'); back_.addColorStop(1, '#0a2a3a');
        g.save(); g.globalAlpha = clamp(p * 2.5); v.fill(back_); g.restore();
        const line = clamp(v.head + 115, 220, 460), top = line + (1 - p) * 700, w = 392, h = 590, x = v.cx - w / 2;
        g.save(); lift(g, e, 50, 0.6); box(g, x - 14, top - 14, w + 28, h + 28, 66, '#0b0b0d'); g.restore();
        box(g, x - 14, top - 14, w + 28, h + 28, 66); g.strokeStyle = '#55575f'; g.lineWidth = 3; g.stroke();
        g.save(); box(g, x, top, w, h, 52); g.clip(); v.full(e.base); g.restore();
        if (p > 0.98) over(g, v, e, top + 70);
        box(g, x + 14, top + 14, 90, 26, 13, '#000');
      },
      'echo-clones'(g, e) {
        const v = set(g, e), leave = 1 - ramp(e.t, e.d - 0.35, e.d);
        v.full(e.base); v.fill(`rgba(0,0,0,${0.45 * ramp(e.t, 0, 0.4) * leave})`);
        for (const [dx, delay, from] of [[-250, 0.5, 0.8], [250, 0.5, 0.8], [-135, 0.25, 0.3], [135, 0.25, 0.3]]) {
          const p = out(ramp(e.t, from, from + 0.5)) * leave;
          if (!p) continue;
          g.save(); g.globalAlpha = p * (delay > 0.3 ? 0.55 : 0.8); g.translate(dx * p, delay * 60); g.filter = 'saturate(.5) brightness(.85)';
          if (e.reel) moment(g, e, (e.t - delay - e.reel.offset) * e.reel.fps, 0, 0, v.w, 960); else v.full(e.person);
          g.restore();
        }
        v.full(e.person);
      },
      'words-behind'(g, e) {
        const v = set(g, e), p = edges(e);
        v.full(e.base); v.fill(`rgba(0,0,0,${0.5 * p})`);
        const word = `${(e.c.word || 'WATCH THIS').toUpperCase()} · `, w = wide(g, word, 150, 900);
        g.save(); g.globalAlpha = p; g.textBaseline = 'middle'; g.textAlign = 'left';
        for (let r = 0; r < 4; r++) {
          const x = ((((r % 2 ? 1 : -1) * e.t * 220 + r * 170) % w) + w) % w - w, y = 110 + r * 150;
          for (let k = 0; k * w + x < v.w; k++) {
            if (r % 2) { g.font = `900 150px ${kit.FONT}`; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.strokeText(word, x + k * w, y); }
            else tag(g, word, x + k * w, y, 150, 900, '#ffcc1a', 'left');
          }
        }
        g.restore();
        v.full(e.person);
      },
      multiply(g, e) {
        const v = set(g, e), at = e.t / e.d, n = at < 0.2 ? 1 : at < 0.45 ? 2 : at < 0.85 ? 3 : 1;
        const since = e.t - e.d * (at < 0.2 ? 0 : at < 0.45 ? 0.2 : at < 0.85 ? 0.45 : 0.85), s = 1 + 0.14 * (1 - out(since / 0.25));
        v.fill('#000');
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
          const w = v.w / n, h = 960 / n, gap = n > 1 ? 2 : 0;
          g.save(); g.beginPath(); g.rect(c * w + gap, r * h + gap, w - gap * 2, h - gap * 2); g.clip();
          g.translate(c * w + w / 2, r * h + h / 2); g.scale(s / n, s / n);
          if (n > 1) g.filter = `hue-rotate(${((r * n + c) * 47) % 360}deg)`;
          g.drawImage(e.base, -v.w / 2, -480, v.w, 960); g.restore();
        }
      },
      'spin-ring'(g, e) {
        const v = set(g, e), p = edges(e), turn = (e.t / 4) * Math.PI * 2, n = 9, R = 330;
        v.full(e.base);
        g.save(); g.globalAlpha = p; v.fill('#0b0c0e');
        const panels = [...Array(n).keys()].map((i) => ({ i, a: (i / n) * Math.PI * 2 + turn })).sort((x, y) => Math.cos(x.a) - Math.cos(y.a));
        // Each moment is drawn once on a card, then bent around the ring a slice at a time.
        const card = (spin_ ??= mk(270, 480));
        for (const { i, a } of panels) {
          moment(card.getContext('2d'), e, i % count(e), 0, 0, 270, 480);
          const half = 0.3, slices = 24;
          for (let s = 0; s < slices; s++) {
            const a0 = a - half + (s / slices) * half * 2, a1 = a - half + ((s + 1) / slices) * half * 2;
            const proj = (an) => { const f = 900 / (900 - Math.cos(an) * R + R); return [v.cx + Math.sin(an) * R * f, f]; };
            const [x0, f0] = proj(a0), [x1] = proj(a1);
            if (x1 <= x0) continue;
            const h = 330 * f0;
            g.globalAlpha = p * (0.35 + 0.65 * clamp((Math.cos(a) + 1) / 2));
            g.drawImage(card, (s * 270) / slices, 0, 270 / slices, 480, x0, 450 - h / 2, x1 - x0 + 1, h);
          }
        }
        g.restore();
      },
      'gallery-wall'(g, e) {
        const v = set(g, e);
        v.full(e.base);
        g.save(); g.globalAlpha = edges(e); v.fill('#08080a');
        g.translate(v.cx, 480); g.rotate(-0.2); g.transform(1, 0, -0.08, 1, 0, 0); g.translate(-v.cx, -480);
        const columns = Math.ceil(v.w / 196) + 2;
        for (let c = -1; c < columns; c++) {
          const shift = ((((e.t / 4) * 360 * (c % 2 ? 1 : -1) + c * 110) % 360) + 360) % 360;
          for (let r = -2; r < 5; r++) {
            const x = c * 196 - 40, y = r * 360 + shift - 100;
            if (x > v.w + 120) continue;
            g.save(); box(g, x, y, 180, 340, 18); g.clip(); moment(g, e, ((c + 2) * 7 + (r + 3) * 3) % count(e), x, y, 180, 340); g.restore();
          }
        }
        g.restore();
        const shade = g.createRadialGradient(v.cx, 480, 180, v.cx, 480, 620); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.85)');
        g.save(); g.globalAlpha = edges(e); v.fill(shade); g.restore();
      },
      'slice-in'(g, e) {
        const v = set(g, e), lock = out(ramp(e.t, e.d * 0.55, e.d * 0.75));
        if (lock >= 1) return v.full(e.base);
        v.fill('#000');
        for (let i = 0; i < 3; i++) {
          const p = out(ramp(e.t, i * 0.16, i * 0.16 + 0.55)), dir = i % 2 ? 1 : -1, gap = 3 * (1 - lock);
          g.save(); g.beginPath(); g.rect((i * v.w) / 3 + gap, (1 - p) * 960 * dir, v.w / 3 - gap * 2, 960); g.clip();
          g.translate(0, (1 - p) * 960 * dir); moment(g, e, [1, count(e) / 2, count(e) - 2][i], 0, 0, v.w, 960); g.restore();
        }
        g.save(); g.globalAlpha = lock; v.full(e.base); g.restore();
      },
      'word-zoom'(g, e) {
        const v = set(g, e);
        v.full(e.base);
        const zoom = ramp(e.t, 0.5, e.d - 0.15), fade = ramp(e.t, e.d - 0.35, e.d - 0.05);
        if (fade >= 1) return;
        const words = (e.c.word || 'WATCH THIS').toUpperCase().split(/\s+/);
        const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
        const a = paper(g), s = Math.pow(60, zoom ** 2);
        a.fillStyle = '#0b0c0e'; a.fillRect(0, 0, v.w, 960);
        a.globalCompositeOperation = 'destination-out'; a.translate(v.cx, 440); a.scale(s, s);
        lines.forEach((line, i) => text(a, line, 0, i * 135, fit(a, line, 150, v.w - 70, 900), { weight: 900, align: 'center', color: '#000' }));
        stamp(g, Math.min(out(ramp(e.t, 0, 0.25)), 1 - fade));
      },
      glitch(g, e) {
        const v = set(g, e);
        const hit = Math.max(0, ...[0.15, Math.max(0.8, e.d * 0.6)].map((h) => (e.t >= h && e.t < h + 0.35 ? 1 - (e.t - h) / 0.35 : 0)));
        if (!hit) return v.full(e.base);
        v.fill('#000');
        for (const [color, dx] of [['#f00', -26], ['#0f0', 0], ['#00f', 26]]) {
          const a = paper(g);
          a.drawImage(e.base, 0, 0, v.w, 960); a.globalCompositeOperation = 'multiply'; a.fillStyle = color; a.fillRect(0, 0, v.w, 960);
          g.save(); g.setTransform(1, 0, 0, 1, dx * hit * v.px, 0); g.globalCompositeOperation = 'lighter'; g.drawImage(sheet, 0, 0); g.restore();
        }
        tear(g, v, 9, Math.floor(e.t * 20) * 10, hit);
      },
      'tape-rewind'(g, e) {
        const v = set(g, e), last = count(e) - 1, i = last - ramp(e.t, 0, e.d * 0.94) * last;
        if (e.t > e.d * 0.94) return v.full(e.base);
        g.save(); g.filter = 'saturate(1.35) contrast(1.05)'; moment(g, e, i, 0, 0, v.w, 960); g.restore();
        g.save(); g.globalAlpha = 0.45; moment(g, e, i, 14, 0, v.w, 960); g.restore();
        for (let k = 0; k < 3; k++) {
          const y = (e.t * 900 + k * 330) % 960;
          strip(g, v, y, 46, 38 * (hash(k + Math.floor(e.t * 20) + 1) - 0.5));
          g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y, v.w, 8);
        }
        g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 960; y += 6) g.fillRect(0, y, v.w, 2);
        tag(g, '◀◀ REW', 36, 66, 34, 800, '#fff', 'left');
      },
      snapshot(g, e) {
        const v = set(g, e), shot = 0.6;
        if (e.t < shot) return v.full(e.base);
        const p = back(ramp(e.t, shot + 0.05, shot + 0.55)), away = ramp(e.t, e.d - 0.4, e.d);
        g.save(); g.filter = `blur(${18 * (1 - away) * v.px}px) brightness(${0.45 + 0.55 * away})`; v.full(e.base); g.restore();
        g.save(); g.translate(v.cx, 440 + away ** 2 * 900); g.rotate(-0.07 * p + away * 0.3); const s = 1.35 - 0.35 * p; g.scale(s, s);
        lift(g, e, 40, 0.55); g.fillStyle = '#f7f5ef'; g.fillRect(-200, -290, 400, 600); noShadow(g);
        moment(g, e, 0, -176, -266, 352, 470);
        if (e.c.caption) { g.font = '46px "Bradley Hand", "Comic Sans MS", cursive'; g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.c.caption, 0, 255, 350); }
        g.restore();
        v.fill(`rgba(255,255,255,${1 - ramp(e.t, shot, shot + 0.22)})`);
      },
      camcorder(g, e) {
        const v = set(g, e), at = e.at ? { x: e.at.x * 0.75, y: e.at.y * 0.75 } : { x: v.cx, y: 300 };
        const z = 1 + 0.35 * out(ramp(e.t, e.d * 0.3, e.d * 0.3 + 0.18)) * (1 - out(ramp(e.t, e.d * 0.65, e.d * 0.65 + 0.18)));
        g.save(); g.translate(at.x, at.y); g.scale(z, z); g.translate(-at.x, -at.y); g.filter = 'saturate(1.2) contrast(1.08)'; v.full(e.base); g.restore();
        g.strokeStyle = '#fff'; g.lineWidth = 5;
        for (const [x, y, dx, dy] of [[30, 90, 1, 1], [v.w - 30, 90, -1, 1], [30, 850, 1, -1], [v.w - 30, 850, -1, -1]]) { g.beginPath(); g.moveTo(x, y + 46 * dy); g.lineTo(x, y); g.lineTo(x + 46 * dx, y); g.stroke(); }
        const snap = out(ramp(e.t, 0.3, 0.65)), size = 300 - 130 * snap;
        g.strokeStyle = snap > 0.95 ? '#7cf25a' : '#fff'; g.lineWidth = 3; g.strokeRect(at.x - size / 2, at.y - size / 2, size, size);
        if (e.t % 1 < 0.6) { g.fillStyle = '#ff2d2d'; g.beginPath(); g.arc(58, 128, 11, 0, 7); g.fill(); }
        tag(g, 'REC', 80, 129, 28, 800, '#fff', 'left');
        tag(g, `00:00:${String(Math.floor(e.t)).padStart(2, '0')}:${String(Math.floor((e.t % 1) * 24)).padStart(2, '0')}`, v.w - 60, 129, 26, 600, '#fff', 'right');
        g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3; g.strokeRect(v.w - 120, 806, 60, 26); g.fillRect(v.w - 58, 813, 6, 12); g.fillRect(v.w - 115, 811, 36, 16);
        tag(g, `${z.toFixed(1)}x`, 58, 820, 28, 700, '#fff', 'left');
      },
      'tv-off'(g, e) {
        const v = set(g, e), off = ramp(e.t, e.d * 0.3, e.d * 0.3 + 0.35), on = ramp(e.t, e.d * 0.7, e.d * 0.7 + 0.35), open = on > 0 ? on : 1 - off;
        if (open >= 0.999) return v.full(e.base);
        v.fill('#000');
        const sy = Math.max(0.006, out(clamp((open - 0.35) / 0.65))), sx = clamp(open / 0.35);
        if (!sx) return;
        g.save(); g.translate(v.cx, 480); g.scale(sx, sy); g.translate(-v.cx, -480); v.full(e.base); g.restore();
        g.save(); g.shadowColor = '#cfe8ff'; g.shadowBlur = 40 * v.px; g.fillStyle = `rgba(255,255,255,${1 - clamp((open - 0.35) / 0.3)})`; g.fillRect(v.cx - v.cx * sx, 477, v.w * sx, 6); g.restore();
      },
    };
    let spin_;
    /** A band of what is on screen, slid sideways. */
    function strip(g, v, y, h, dx) {
      const k = g.canvas.height / 960;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(g.canvas, 0, y * k, g.canvas.width, h * k, dx * k, y * k, g.canvas.width, h * k); g.restore();
    }
    function tear(g, v, bands, seed, strength) {
      for (let i = 0; i < bands; i++) strip(g, v, hash(seed + i + 1) * 960, 8 + hash(seed + i + 2) * 60, (hash(seed + i + 3) - 0.5) * 120 * strength);
    }

    return {
      draw: { ...cards, ...tricks },
      /** These paint the footage itself, so they move with the camera. */
      picture: Object.keys(tricks),
      /** These put their own card or words where captions sit. */
      covers: ['yt-glass', 'yt-bell', 'yt-channel', 'save-post', 'sticker-note', 'comment-word', 'comment-glass', 'word-zoom', 'snapshot'],
      cutout: ['frame-breakout', 'phone-breakout', 'echo-clones', 'words-behind'],
    };
  };
})();
